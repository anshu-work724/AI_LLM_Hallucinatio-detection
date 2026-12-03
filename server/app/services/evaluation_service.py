import json
from groq import Groq
from app.core.config import settings
from app.schemas.execution import EvaluationResult
from app.services.llm_service import get_client


def _extract_json(content: str) -> dict:
    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        if content.endswith("```"):
            content = content[:-3]
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        start, end = content.find("{"), content.rfind("}")
        if start >= 0 and end > start:
            return json.loads(content[start : end + 1])
        raise


def evaluate_answer(question: str, answer: str, model: str) -> EvaluationResult:
    """Use a second LLM call as a heuristic judge when no reference document is supplied."""
    client: Groq = get_client()
    prompt = f"""
Assess the generated tutoring answer for likely hallucinations WITHOUT external reference context.
Use the question and answer to assess relevance, internal consistency, overconfident claims, invented specifics,
and claims that appear implausible or unsupported by the question. Do not claim that a real-world fact is verified
when you have no source. If you cannot reasonably judge the answer, return an inconclusive status and null verdict.
A false verdict means you found no clear signs of hallucination, not that every claim has been fact-checked.
Return ONLY valid JSON with this schema:
{{
  "status": "completed" | "inconclusive",
  "is_hallucination": true | false | null,
  "explanation": "brief explanation, explicitly acknowledge the limits of this context-free assessment",
  "confidence": number from 0 to 1 or null
}}
Use status "completed" only when you can make a reasoned judgement from the question and answer. Otherwise use
"inconclusive" with a null verdict. Do not invent evidence or pretend to have checked sources.

QUESTION:
{question}

ASSISTANT ANSWER:
{answer}
"""
    response = client.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "system",
                "content": "You are a conservative hallucination judge. Return only the JSON object requested by the user.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0,
        response_format={"type": "json_object"},
    )
    content = response.choices[0].message.content or "{}"
    data = _extract_json(content)
    status = data.get("status", "inconclusive")
    if status not in {"completed", "inconclusive"}:
        status = "inconclusive"
    verdict = data.get("is_hallucination")
    if not isinstance(verdict, bool):
        verdict = None
        status = "inconclusive"
    confidence = data.get("confidence")
    if not isinstance(confidence, (int, float)) or isinstance(confidence, bool) or not 0 <= confidence <= 1:
        confidence = None
    if status == "inconclusive":
        verdict = None
    explanation = data.get("explanation")
    if not isinstance(explanation, str) or not explanation.strip():
        explanation = "The evaluator could not provide a reliable explanation. This context-free result is only an estimate."
    return EvaluationResult(
        status=status,
        is_hallucination=verdict,
        explanation=explanation,
        confidence=float(confidence) if confidence is not None else None,
    )
