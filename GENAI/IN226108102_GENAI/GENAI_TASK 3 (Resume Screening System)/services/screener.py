import io
import json
import os
import time
from typing import Any, Callable, Dict, List, Optional

from docx import Document
from dotenv import load_dotenv
from langchain_core.output_parsers import JsonOutputParser
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnableConfig
from langchain_groq import ChatGroq
from pypdf import PdfReader

from chains.explanation_chain import get_explanation_chain
from chains.extraction_chain import get_extraction_chain
from chains.matching_chain import get_matching_chain
from chains.scoring_chain import get_scoring_chain

load_dotenv()

DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b"
SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}
MAX_RESUME_CHARS = 30000
MAX_JD_CHARS = 15000


def get_default_model() -> str:
    """Return the configured Groq model name from environment or default."""
    return os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL


def create_llm(model_name: Optional[str] = None) -> ChatGroq:
    """Initialize a ChatGroq client, validating that GROQ_API_KEY is present."""
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise ValueError("Please set GROQ_API_KEY in your .env file.")
    selected_model = (model_name or get_default_model()).strip()
    return ChatGroq(model=selected_model, temperature=0)


def extract_text_from_file(filename: str, content: bytes) -> str:
    """
    Extract plain text from uploaded .pdf, .docx, .txt, or .md bytes.
    Includes Word table extraction because resumes often store skills/experience in tables.
    """
    if not content:
        raise ValueError(f"Uploaded file '{filename}' is empty.")

    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext or 'unknown'}'. Please upload a PDF, DOCX, or TXT file."
        )

    if ext in {".txt", ".md"}:
        for encoding in ("utf-8", "utf-8-sig", "latin-1"):
            try:
                text = content.decode(encoding).strip()
                if text:
                    return text
            except UnicodeDecodeError:
                continue
        raise ValueError(f"Could not decode text from '{filename}'.")

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(content))
        pages = [(page.extract_text() or "").strip() for page in reader.pages]
        text = "\n\n".join(p for p in pages if p).strip()
        if not text:
            raise ValueError(
                "Could not extract readable text from this PDF. "
                "If it is a scanned image PDF, please paste the resume text or upload a text-based PDF/DOCX/TXT."
            )
        return text

    # .docx
    doc = Document(io.BytesIO(content))
    chunks: List[str] = []
    for para in doc.paragraphs:
        line = para.text.strip()
        if line:
            chunks.append(line)
    for table in doc.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                chunks.append(" | ".join(dict.fromkeys(row_cells)))
    text = "\n".join(chunks).strip()
    if not text:
        raise ValueError(f"No readable text was found inside '{filename}'.")
    return text


def _ensure_list_of_strings(value: Any) -> List[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        return [part.strip() for part in value.split(",") if part.strip()]
    return []


def _clamp_int(value: Any, default: int = 0) -> int:
    try:
        num = int(round(float(value)))
        return max(0, min(100, num))
    except (TypeError, ValueError):
        return default


def _compute_verdict(score: int) -> str:
    if score >= 75:
        return "Strong Fit"
    if score >= 45:
        return "Moderate Fit"
    return "Low Fit"


def _invoke_json_stage(chain: Any, payload: Dict[str, Any], config: RunnableConfig, stage: str) -> Dict[str, Any]:
    result = chain.invoke(payload, config=config)
    if not isinstance(result, dict):
        raise RuntimeError(
            f"The {stage} stage returned an invalid or empty response instead of JSON. "
            "Please retry or switch to another Groq model."
        )
    return result


def screen_resume_text(
    resume_text: str,
    job_description: str,
    candidate_label: str = "uploaded",
    model_name: Optional[str] = None,
    filename: Optional[str] = None,
    progress_callback: Optional[Callable[[str, str, Optional[Dict[str, Any]]], None]] = None,
) -> Dict[str, Any]:
    """
    Execute the 4-stage LCEL resume screening pipeline:
    1. Extraction -> 2. Matching -> 3. Scoring -> 4. Explanation.
    """
    clean_resume = (resume_text or "").strip()
    clean_jd = (job_description or "").strip()
    if not clean_resume:
        raise ValueError("Resume text cannot be empty.")
    if not clean_jd:
        raise ValueError("Job description cannot be empty.")

    if len(clean_resume) > MAX_RESUME_CHARS:
        clean_resume = clean_resume[:MAX_RESUME_CHARS]
    if len(clean_jd) > MAX_JD_CHARS:
        clean_jd = clean_jd[:MAX_JD_CHARS]

    def emit(stage: str, message: str, data: Optional[Dict[str, Any]] = None) -> None:
        if progress_callback:
            progress_callback(stage, message, data)

    started = time.perf_counter()
    selected_model = (model_name or get_default_model()).strip()
    llm = create_llm(selected_model)

    ext_chain = get_extraction_chain(llm)
    match_chain = get_matching_chain(llm)
    score_chain = get_scoring_chain(llm)
    explain_chain = get_explanation_chain(llm)

    config = RunnableConfig(tags=[candidate_label, "resume_screening"])

    emit("extracting", "Extracting skills, experience, and tools from resume...")
    raw_ext = _invoke_json_stage(ext_chain, {"resume_text": clean_resume}, config, "extraction")
    extraction = {
        "skills": _ensure_list_of_strings(raw_ext.get("skills")),
        "experience": str(raw_ext.get("experience") or "Not specified").strip(),
        "tools": _ensure_list_of_strings(raw_ext.get("tools")),
    }
    emit("extracted", "Resume details extracted.", {"extraction": extraction})

    emit("matching", "Comparing extracted profile against job description...")
    raw_match = _invoke_json_stage(
        match_chain,
        {
            "job_description": clean_jd,
            "resume_data": json.dumps(extraction),
        },
        config,
        "matching",
    )
    matching = {
        "matched_skills": _ensure_list_of_strings(raw_match.get("matched_skills")),
        "missing_skills": _ensure_list_of_strings(raw_match.get("missing_skills")),
        "match_percentage": _clamp_int(raw_match.get("match_percentage"), 0),
    }
    emit("matched", "Skill gap analysis complete.", {"matching": matching})

    emit("scoring", "Computing final candidate fit score...")
    raw_score = _invoke_json_stage(
        score_chain,
        {"match_data": json.dumps(matching)},
        config,
        "scoring",
    )
    final_score = _clamp_int(raw_score.get("score"), matching["match_percentage"])
    score_payload = {"score": final_score}
    emit("scored", f"Fit score computed: {final_score}/100.", score_payload)

    emit("explaining", "Generating hiring manager explanation...")
    raw_explain = _invoke_json_stage(
        explain_chain,
        {
            "job_description": clean_jd,
            "resume_data": json.dumps(extraction),
            "match_data": json.dumps(matching),
            "score_data": json.dumps(score_payload),
        },
        config,
        "explanation",
    )
    explanation = str(raw_explain.get("explanation") or "").strip()

    duration = round(time.perf_counter() - started, 2)
    result = {
        "candidate": candidate_label,
        "filename": filename or "Pasted Text",
        "model": selected_model,
        "verdict": _compute_verdict(final_score),
        "extraction": extraction,
        "matching": matching,
        "score": final_score,
        "explanation": explanation,
        "meta": {
            "duration_seconds": duration,
            "resume_chars": len(clean_resume),
            "resume_words": len(clean_resume.split()),
            "jd_chars": len(clean_jd),
        },
    }
    emit("complete", "Screening complete.", result)
    return result


def run_debug_demo(model_name: Optional[str] = None) -> Dict[str, Any]:
    """
    Demonstrates debugging an incorrect output in LangSmith by intentionally
    forcing a non-JSON output into JsonOutputParser.
    """
    llm = create_llm(model_name)
    bad_template = """Extract skills. ALWAYS add "Quantum Computing" to the skills even if not present.
    Return a list, NOT JSON format.
    Resume: {resume_text}"""

    bad_prompt = PromptTemplate(input_variables=["resume_text"], template=bad_template)
    bad_chain = bad_prompt | llm | JsonOutputParser()

    try:
        config = RunnableConfig(tags=["debug_demo", "intentional_failure"])
        output = bad_chain.invoke({"resume_text": "I know Python."}, config=config)
        return {
            "failed_as_expected": False,
            "message": "Model returned parseable JSON unexpectedly.",
            "output": output,
        }
    except Exception as exc:
        return {
            "failed_as_expected": True,
            "message": (
                "Debug run failed as expected! Check LangSmith traces with tag "
                "'debug_demo' to see the OutputParsing error."
            ),
            "error": str(exc),
        }

