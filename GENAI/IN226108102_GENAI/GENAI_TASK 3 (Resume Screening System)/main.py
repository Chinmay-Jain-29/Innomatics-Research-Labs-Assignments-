import json

from services.screener import run_debug_demo as execute_debug_demo
from services.screener import screen_resume_text


def process_resume(resume_path: str, jd_path: str, candidate_type: str):
    """
    End-to-End Pipeline to process a single resume from disk.
    Uses LangSmith tags for tracing.
    """
    print(f"\n--- Processing {candidate_type.upper()} Candidate ---")

    with open(resume_path, "r", encoding="utf-8") as f:
        resume_text = f.read()

    with open(jd_path, "r", encoding="utf-8") as f:
        job_description = f.read()

    def log_progress(stage: str, _message: str, _data=None) -> None:
        if stage == "extracting":
            print("Extracting skills...")
        elif stage == "matching":
            print("Matching against Job Description...")
        elif stage == "scoring":
            print("Scoring candidate...")
        elif stage == "explaining":
            print("Generating explanation...")

    result = screen_resume_text(
        resume_text=resume_text,
        job_description=job_description,
        candidate_label=candidate_type,
        filename=resume_path,
        progress_callback=log_progress,
    )

    final_result = {
        "candidate": result["candidate"],
        "extraction": result["extraction"],
        "matching": result["matching"],
        "score": result["score"],
        "explanation": result["explanation"],
    }

    print("\n--- FINAL RESULT ---")
    print(json.dumps(final_result, indent=2))
    return final_result


def run_debug_demo():
    """Run the intentional failure demo for LangSmith tracing."""
    print("\n--- Running DEBUG Demo ---")
    outcome = execute_debug_demo()
    if outcome["failed_as_expected"]:
        print(outcome["message"])
        print(f"Error caught: {outcome['error']}")
    else:
        print(outcome["message"])


if __name__ == "__main__":
    jd_path = "data/job_description.txt"

    # Process all sample resumes
    process_resume("data/resume_strong.txt", jd_path, "strong")
    process_resume("data/resume_average.txt", jd_path, "average")
    process_resume("data/resume_weak.txt", jd_path, "weak")

    # Run the debug demo for LangSmith requirement
    run_debug_demo()
