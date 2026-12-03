# LLM Hallucination Detection API

FastAPI backend for generating a tutoring answer, assessing it with a second Groq LLM call, and saving each run to execution history.

## 1. Environment

Use Python 3.11+ (Python 3.12 is supported). From this directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Set `GROQ_API_KEY` in `.env`. Configure `DATABASE_URL` for your local PostgreSQL database, or leave the setting pointed at SQLite for a quick local smoke test. Do not commit `.env`.

## 2. Start the API

From the `server/` directory:

```bash
uvicorn app.main:app --reload
```

- Swagger UI: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/health

## 3. API contract

- `POST /api/v1/executions/run` with `{ "question": "...", "model": "openai/gpt-oss-20b" }`
- `GET /api/v1/executions?limit=100&offset=0&search=&hallucination=all`
- `GET /api/v1/executions/{execution_id}`

The run endpoint creates its execution-history row automatically. The old dataset/save and playground endpoints are removed. Reference context is not accepted by the public request contract. The evaluator performs a context-free LLM-based assessment, so its verdict is a heuristic and must not be interpreted as a fact-check against authoritative sources.

## 4. Existing database compatibility

The code retains a few internal legacy columns (`reference_context`, `evaluation_model`, and `evaluation_method`) because older PostgreSQL tables may require them. They are not accepted from the client or returned in the API response. `create_all()` creates missing tables but does not migrate or delete columns/tables from an existing database. The old `dataset_records` table, if present, is left untouched and is no longer exposed through routes.
