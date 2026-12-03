import time
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.execution import Execution
from app.services.llm_service import generate_answer
from app.services.evaluation_service import evaluate_answer


def run_execution(db: Session, payload):
    started = time.perf_counter()
    generation_model = payload.model or settings.default_generation_model
    evaluation_model = settings.default_evaluation_model
    answer, usage = generate_answer(payload.question, generation_model)
    try:
        evaluation = evaluate_answer(payload.question, answer, evaluation_model)
    except Exception as exc:
        # Keep the generated answer available and never fabricate a verdict if evaluation fails.
        from app.schemas.execution import EvaluationResult
        evaluation = EvaluationResult(
            status="failed",
            is_hallucination=None,
            explanation=f"Evaluation could not be completed ({type(exc).__name__}). Check backend logs and model configuration.",
            confidence=None,
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    record = Execution(
        question=payload.question,
        # Retained internally for compatibility with databases created by an earlier schema.
        reference_context="",
        answer=answer,
        generation_model=generation_model,
        evaluation_model=evaluation_model,
        evaluation_status=evaluation.status,
        is_hallucination=evaluation.is_hallucination,
        explanation=evaluation.explanation,
        evaluation_method="llm_judge",
        confidence=evaluation.confidence,
        duration_ms=duration_ms,
        total_tokens=usage.get("total_tokens"),
        input_tokens=usage.get("input_tokens"),
        output_tokens=usage.get("output_tokens"),
        estimated_cost_usd=None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
