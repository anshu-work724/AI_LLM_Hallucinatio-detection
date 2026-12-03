from fastapi import APIRouter, Depends, HTTPException, Query
from groq import GroqError
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.execution import Execution
from app.schemas.execution import ExecutionOut, RunRequest
from app.services.execution_service import run_execution
from app.services.llm_service import LLMConfigurationError

api_router = APIRouter()


@api_router.post("/executions/run", response_model=ExecutionOut, tags=["Executions"])
def create_execution(payload: RunRequest, db: Session = Depends(get_db)):
    try:
        return run_execution(db, payload)
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GroqError as exc:
        db.rollback()
        raise HTTPException(status_code=502, detail=f"LLM provider request failed: {type(exc).__name__}") from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Execution failed. Check backend logs for details.") from exc


@api_router.get("/executions", response_model=list[ExecutionOut], tags=["Executions"])
def list_executions(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    search: str = Query(default="", max_length=500),
    hallucination: str = Query(default="all", pattern="^(all|true|false|inconclusive|failed)$"),
    db: Session = Depends(get_db),
):
    query = select(Execution)
    term = search.strip().lower()
    if term:
        query = query.where(
            or_(
                func.lower(Execution.question).contains(term),
                func.lower(Execution.answer).contains(term),
            )
        )
    if hallucination == "true":
        query = query.where(Execution.evaluation_status == "completed", Execution.is_hallucination.is_(True))
    elif hallucination == "false":
        query = query.where(Execution.evaluation_status == "completed", Execution.is_hallucination.is_(False))
    elif hallucination in {"inconclusive", "failed"}:
        query = query.where(Execution.evaluation_status == hallucination)
    query = query.order_by(desc(Execution.created_at)).offset(offset).limit(limit)
    return list(db.scalars(query).all())


@api_router.get("/executions/{execution_id}", response_model=ExecutionOut, tags=["Executions"])
def get_execution(execution_id: str, db: Session = Depends(get_db)):
    record = db.get(Execution, execution_id)
    if not record:
        raise HTTPException(status_code=404, detail="Execution not found")
    return record
