import pytest
from pydantic import ValidationError
from app.schemas.execution import RunRequest


def test_run_request_accepts_only_question_and_optional_generation_model():
    payload = RunRequest(question="  Explain photosynthesis  ", model="openai/gpt-oss-20b")
    assert payload.question == "Explain photosynthesis"
    assert payload.model == "openai/gpt-oss-20b"


def test_run_request_rejects_removed_reference_context_field():
    with pytest.raises(ValidationError):
        RunRequest(question="What is the fee?", reference_context="old context")


def test_run_request_rejects_empty_question():
    with pytest.raises(ValidationError):
        RunRequest(question="   ")
