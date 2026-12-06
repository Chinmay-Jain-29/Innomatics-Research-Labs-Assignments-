# 🚀 SmartRecruit: AI-Powered Resume Screening System

[![Python](https://img.shields.io/badge/Python-3.9+-blue.svg)](https://www.python.org/)
[![LangChain](https://img.shields.io/badge/Powered%20by-LangChain-green.svg)](https://langchain.com/)
[![Groq](https://img.shields.io/badge/LLM-Groq-orange.svg)](https://groq.com/)
[![LangSmith](https://img.shields.io/badge/Tracing-LangSmith-black.svg)](https://smith.langchain.com/)

An end-to-end AI resume screening and candidate evaluation pipeline built with **LangChain (LCEL)**, **Groq Cloud** (`qwen/qwen3.8-27b`), and **LangSmith** observability. It extracts structured candidate information from resumes, compares it against a job description, computes a fitness score, and generates a clear hiring explanation.

---

## 🌟 Key Features

- **🖥️ Interactive Web UI**: Upload real-time resumes (`.pdf`, `.docx`, `.txt`) or paste text, track live 4-stage pipeline progress, view fit score gauges, skill-gap chips, hiring explanations, and compare candidates in a ranked table.
- **⚡ Fast Inference**: Uses Groq's `qwen/qwen3.8-27b` model (configurable via `GROQ_MODEL`) with `temperature=0` for consistent, fast evaluations.
- **🔍 Structured Extraction**: Few-shot prompting extracts `skills`, `experience`, and `tools` from raw resume text into JSON.
- **🧩 Semantic Matching**: Compares extracted resume data against the job description to produce `matched_skills`, `missing_skills`, and `match_percentage`.
- **📊 Automated Scoring**: Computes an integer `score` (`0–100`) while penalizing missing core requirements.
- **💬 Transparent Explanations**: Generates an `explanation` summarizing why the score was assigned, key strengths, and missing requirements.
- **🛠️ LangSmith Observability & Debug Demo**: Tags every run (`strong`, `average`, `weak`, `resume_screening`) and includes `run_debug_demo()` (`debug_demo`, `intentional_failure`) to demonstrate catching `JsonOutputParser` failures in LangSmith.

---

## 🏗️ System Architecture

```mermaid
graph TD
    R[Resume Text] --> Extract[Extraction Chain]
    Extract -->|skills, experience, tools| Match[Matching Chain]
    JD[Job Description] --> Match
    Match -->|matched_skills, missing_skills, match_percentage| Score[Scoring Chain]
    Score -->|score| Explain[Explanation Chain]
    R --> Explain
    JD --> Explain
    Match --> Explain
    Explain -->|Final JSON Report| Output[Console Output]

    subgraph Observability
        Extract -.-> LS[LangSmith Tracing]
        Match -.-> LS
        Score -.-> LS
        Explain -.-> LS
    end
```

---

## 🛠️ Tech Stack

- **Language**: Python 3.9+
- **Framework**: [LangChain](https://www.langchain.com/) (`langchain`, `langchain-core` via LCEL)
- **LLM Provider**: [Groq](https://groq.com/) via `langchain-groq` (`qwen/qwen3.8-27b` by default)
- **Output Parsing**: `JsonOutputParser`
- **Backend & UI**: FastAPI, Uvicorn, HTML/CSS/JavaScript (`static/`)
- **Document Parsing**: `pypdf` (PDF), `python-docx` (Word DOCX including tables)
- **Configuration**: `python-dotenv`, `pydantic`
- **Observability**: [LangSmith](https://smith.langchain.com/)

---

## 📂 Project Structure

```text
GENAI_TASK 3 (Resume Screening System)/
├── chains/
│   ├── extraction_chain.py   # Resume -> structured skills, experience, tools
│   ├── matching_chain.py     # Extracted resume + JD -> matched/missing skills & %
│   ├── scoring_chain.py      # Match details -> integer score (0-100)
│   └── explanation_chain.py  # Full context -> human-readable reasoning
├── prompts/
│   ├── extract_prompt.py     # Few-shot extraction prompt template
│   ├── match_prompt.py       # Strict JSON matching prompt template
│   ├── score_prompt.py       # Scoring rubric prompt template
│   └── explain_prompt.py     # Hiring manager explanation prompt template
├── data/
│   ├── job_description.txt   # Sample Data Scientist job description
│   ├── resume_strong.txt     # Strong candidate sample resume
│   ├── resume_average.txt    # Average candidate sample resume
│   └── resume_weak.txt       # Weak candidate sample resume
├── services/
│   └── screener.py       # Shared 4-stage pipeline + PDF/DOCX/TXT text extraction
├── static/
│   ├── index.html        # Interactive Web UI
│   ├── styles.css        # Dashboard styling
│   └── app.js            # Live streaming, file preview, and candidate comparison
├── app.py                # FastAPI Web UI server (http://127.0.0.1:8000)
├── main.py               # CLI entry point (runs 3 sample resumes + debug demo)
├── requirements.txt          # Python dependencies
├── .env                      # Environment variables (ignored by git)
├── .gitignore                # Git ignore rules
└── README.md                 # Project documentation
```

---

## 🚀 Step-by-Step Guide to Run This Project

### Step 1: Prerequisites
- **Python 3.9+** installed on your system
- A **Groq API Key** (get one from [Groq Console](https://console.groq.com/))
- *(Optional)* A **LangSmith API Key** (get one from [LangSmith](https://smith.langchain.com/)) for trace monitoring

### Step 2: Open the Project Directory
```bash
cd "GENAI_TASK 3 (Resume Screening System)"
```

### Step 3: Create and Activate a Virtual Environment

**Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```
> If PowerShell blocks script execution, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` first, or use Command Prompt below.

**Windows (Command Prompt):**
```cmd
python -m venv venv
venv\Scripts\activate.bat
```

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

### Step 4: Install Dependencies
```bash
pip install -r requirements.txt
```

### Step 5: Configure Environment Variables (`.env`)
Create a `.env` file in the project root directory (if not already present) and add your API keys:

```env
# Required
GROQ_API_KEY=your_groq_api_key_here

# Optional: LangSmith Tracing
LANGCHAIN_TRACING_V2=true
LANGCHAIN_ENDPOINT=https://api.smith.langchain.com
LANGCHAIN_API_KEY=your_langsmith_api_key_here
LANGCHAIN_PROJECT=Resume-Screener
```

> [!IMPORTANT]
> `GROQ_API_KEY` is required — `main.py` raises a `ValueError` if it is missing. LangSmith variables are optional, though recommended to inspect traces.

### Step 6: Run the Application

#### Option A — Interactive Web UI (Recommended)
Start the FastAPI web server:
```bash
python app.py
```
Then open **[http://127.0.0.1:8000](http://127.0.0.1:8000)** in your browser to:
- Upload real-time resumes (`.pdf`, `.docx`, `.txt`) or paste text / load sample resumes
- Edit or upload a custom Job Description
- Watch the 4-stage pipeline (`Extract` -> `Match JD` -> `Score` -> `Explain`) update live
- Inspect the Fit Score gauge, Matched vs Missing requirements, Extracted Skills & Tools, Hiring Manager Explanation, and Candidate Comparison table

#### Option B — Command-Line Demo (`main.py`)
```bash
python main.py
```

### What Happens When You Run `main.py` (CLI)
1. Evaluates three sample resumes against `data/job_description.txt`:
   - `data/resume_strong.txt` (tagged `strong`, `resume_screening`)
   - `data/resume_average.txt` (tagged `average`, `resume_screening`)
   - `data/resume_weak.txt` (tagged `weak`, `resume_screening`)
2. Prints structured JSON results (`extraction`, `matching`, `score`, `explanation`) for each candidate in the terminal.
3. Executes `run_debug_demo()`, which intentionally triggers a prompt/output parsing failure (tagged `debug_demo`, `intentional_failure`) so you can inspect the error trace in LangSmith.

---

## 🧪 Testing with Your Own Resume or Job Description

1. Replace or edit `data/job_description.txt` with your target job description.
2. Add or edit a `.txt` file inside `data/` (for example, `data/my_resume.txt`).
3. Update the calls inside `if __name__ == "__main__":` in `main.py`:
   ```python
   process_resume("data/my_resume.txt", "data/job_description.txt", "custom_candidate")
   ```
4. Run `python main.py` again.

---

## 📈 Debugging with LangSmith

This project includes `run_debug_demo()` in `main.py` to demonstrate LLM observability and failure tracing:
- **Intentional Failure**: Prompts the LLM to output a non-JSON list and add `"Quantum Computing"` while `JsonOutputParser()` expects valid JSON.
- **How to Inspect**: Open your [LangSmith Dashboard](https://smith.langchain.com/), select your project (`LANGCHAIN_PROJECT`), and filter traces by the tag `debug_demo` or `intentional_failure` to view the exact prompt, raw model output, and parser exception.

---

## 🔧 Troubleshooting

- **`No Python at '...'` when using an existing `venv`**: The `venv` folder was created with a Python path that no longer exists on your machine. Delete the old `venv` folder and recreate it using Steps 3–4 above.
- **`ValueError: Please set GROQ_API_KEY in your .env file.`**: Ensure `.env` exists in the same folder where you run `python main.py` and contains a valid `GROQ_API_KEY`.
- **Groq model or API errors**: Verify your `GROQ_API_KEY` is active and check that your configured `GROQ_MODEL` (default `qwen/qwen3.8-27b` in `main.py`) is available on your Groq account.

---

<p align="center">
  Developed by Chinmay Jain — Innomatics Research Labs
</p>
