from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator
from app.core.config import settings


class RunRequest(BaseModel):
    """Public request contract. Supporting context and evaluator settings are not user inputs."""

    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=settings.max_question_chars)
    model: str | None = Field(default=None, max_length=160)

    @field_validator("question")
    @classmethod
    def question_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Question must contain non-whitespace characters")
        return value


class EvaluationResult(BaseModel):
    status: str
    is_hallucination: bool | None = None
    explanation: str | None = None
    confidence: float | None = None


class ExecutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    question: str
    answer: str
    generation_model: str
    evaluation_status: str
    is_hallucination: bool | None
    explanation: str | None
    confidence: float | None
    duration_ms: int | None
    total_tokens: int | None
    input_tokens: int | None
    output_tokens: int | None
    estimated_cost_usd: float | None
    created_at: datetime
