import json
import os
import queue
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from groq import Groq

from services.screener import (
    extract_text_from_file,
    get_default_model,
    run_debug_demo,
    screen_resume_text,
)

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STATIC_DIR = BASE_DIR / "static"

FALLBACK_CHAT_MODELS = [
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "allam-2-7b",
]
EXCLUDED_MODEL_PREFIXES = ("whisper-", "canopylabs/", "meta-llama/llama-prompt-guard")

app = FastAPI(
    title="SmartRecruit — AI Resume Screening System",
    description="Real-time AI resume screening powered by LangChain (LCEL), Groq, and LangSmith.",
    version="1.0.0",
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def _list_groq_chat_models() -> List[str]:
    default_model = get_default_model()
    if not os.getenv("GROQ_API_KEY"):
        return [default_model] if default_model in FALLBACK_CHAT_MODELS else [default_model, *FALLBACK_CHAT_MODELS]
    try:
        client = Groq()
        models = [
            m.id
            for m in client.models.list().data
            if m.id and not m.id.startswith(EXCLUDED_MODEL_PREFIXES) and "safeguard" not in m.id
        ]
        models = sorted(set(models))
        if default_model in models:
            models.remove(default_model)
            models.insert(0, default_model)
        elif default_model:
            models.insert(0, default_model)
        return models or FALLBACK_CHAT_MODELS
    except Exception:
        return FALLBACK_CHAT_MODELS


def _read_sample_file(filename: str) -> str:
    path = DATA_DIR / filename
    if not path.exists():
        return ""
    return path.read_text(encoding="utf-8")


async def _resolve_input_text(
    text_value: Optional[str],
    upload: Optional[UploadFile],
    field_label: str,
) -> Tuple[str, Optional[str]]:
    if upload is not None and upload.filename:
        raw_bytes = await upload.read()
        if raw_bytes:
            extracted = extract_text_from_file(upload.filename, raw_bytes)
            return extracted, upload.filename
    cleaned = (text_value or "").strip()
    if not cleaned:
        raise ValueError(f"Please provide {field_label} text or upload a file.")
    return cleaned, None


@app.get("/")
async def serve_index() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))


@app.get("/api/health")
async def health() -> Dict[str, Any]:
    langsmith_enabled = (
        os.getenv("LANGCHAIN_TRACING_V2", "").lower() == "true"
        and bool(os.getenv("LANGCHAIN_API_KEY"))
    )
    return {
        "status": "ok",
        "groq_configured": bool(os.getenv("GROQ_API_KEY")),
        "default_model": get_default_model(),
        "models": _list_groq_chat_models(),
        "langsmith": {
            "enabled": langsmith_enabled,
            "project": os.getenv("LANGCHAIN_PROJECT", "default"),
        },
    }


@app.get("/api/samples")
async def get_samples() -> Dict[str, Any]:
    return {
        "job_description": _read_sample_file("job_description.txt"),
        "resumes": {
            "strong": {
                "label": "Strong Candidate",
                "filename": "resume_strong.txt",
                "text": _read_sample_file("resume_strong.txt"),
            },
            "average": {
                "label": "Average Candidate",
                "filename": "resume_average.txt",
                "text": _read_sample_file("resume_average.txt"),
            },
            "weak": {
                "label": "Weak Candidate",
                "filename": "resume_weak.txt",
                "text": _read_sample_file("resume_weak.txt"),
            },
        },
    }


@app.post("/api/extract-preview")
async def extract_preview(file: UploadFile = File(...)) -> Dict[str, Any]:
    try:
        raw_bytes = await file.read()
        text = extract_text_from_file(file.filename or "resume.txt", raw_bytes)
        return {
            "filename": file.filename,
            "text": text,
            "chars": len(text),
            "words": len(text.split()),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read file: {exc}") from exc


@app.post("/api/screen")
async def screen_resume(
    resume_text: Optional[str] = Form(default=None),
    job_description: Optional[str] = Form(default=None),
    candidate_label: str = Form(default="realtime_upload"),
    model: Optional[str] = Form(default=None),
    resume_file: Optional[UploadFile] = File(default=None),
    jd_file: Optional[UploadFile] = File(default=None),
) -> JSONResponse:
    try:
        resolved_resume, resume_filename = await _resolve_input_text(
            resume_text, resume_file, "a resume"
        )
        resolved_jd, _ = await _resolve_input_text(
            job_description, jd_file, "a job description"
        )
        result = screen_resume_text(
            resume_text=resolved_resume,
            job_description=resolved_jd,
            candidate_label=candidate_label.strip() or "realtime_upload",
            model_name=model,
            filename=resume_filename,
        )
        return JSONResponse(content=result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/screen-stream")
async def screen_resume_stream(
    resume_text: Optional[str] = Form(default=None),
    job_description: Optional[str] = Form(default=None),
    candidate_label: str = Form(default="realtime_upload"),
    model: Optional[str] = Form(default=None),
    resume_file: Optional[UploadFile] = File(default=None),
    jd_file: Optional[UploadFile] = File(default=None),
) -> StreamingResponse:
    try:
        resolved_resume, resume_filename = await _resolve_input_text(
            resume_text, resume_file, "a resume"
        )
        resolved_jd, _ = await _resolve_input_text(
            job_description, jd_file, "a job description"
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    event_queue: "queue.Queue[Optional[Dict[str, Any]]]" = queue.Queue()

    def progress_callback(stage: str, message: str, data: Optional[Dict[str, Any]] = None) -> None:
        event_queue.put({"event": stage, "message": message, "data": data})

    def worker() -> None:
        try:
            screen_resume_text(
                resume_text=resolved_resume,
                job_description=resolved_jd,
                candidate_label=candidate_label.strip() or "realtime_upload",
                model_name=model,
                filename=resume_filename,
                progress_callback=progress_callback,
            )
        except Exception as exc:
            event_queue.put({"event": "error", "message": str(exc), "data": None})
        finally:
            event_queue.put(None)

    threading.Thread(target=worker, daemon=True).start()

    def event_stream():
        while True:
            item = event_queue.get()
            if item is None:
                break
            yield json.dumps(item) + "\n"

    return StreamingResponse(event_stream(), media_type="application/x-ndjson")


@app.post("/api/debug-demo")
async def trigger_debug_demo(model: Optional[str] = Form(default=None)) -> Dict[str, Any]:
    try:
        return run_debug_demo(model_name=model)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=False)
