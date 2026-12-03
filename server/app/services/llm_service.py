from groq import Groq
from app.core.config import settings


class LLMConfigurationError(RuntimeError):
    pass


def get_client() -> Groq:
    if not settings.groq_api_key:
        raise LLMConfigurationError("GROQ_API_KEY is not configured. Add it to the backend .env file.")
    return Groq(api_key=settings.groq_api_key)


def generate_answer(question: str, model: str) -> tuple[str, dict]:
    client = get_client()
    response = client.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a careful domain-specific tutoring assistant. Answer the user's question clearly. "
                    "Do not invent specific facts, citations, dates, policies, or statistics. If you are uncertain, "
                    "state the uncertainty instead of presenting a guess as a fact."
                ),
            },
            {"role": "user", "content": question},
        ],
    )
    answer = response.choices[0].message.content or ""
    usage = {}
    if response.usage:
        usage = {
            "input_tokens": getattr(response.usage, "prompt_tokens", None),
            "output_tokens": getattr(response.usage, "completion_tokens", None),
            "total_tokens": getattr(response.usage, "total_tokens", None),
        }
    return answer, usage
