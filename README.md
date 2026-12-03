# LLM Hallucination Detection Workspace

A React/Vite frontend backed by a FastAPI API. Each run generates an answer with Groq, calls a separate LLM evaluator, and stores the execution so it can be reopened from history.

## Start locally

**Backend terminal**

```bash
cd server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Add your GROQ_API_KEY and verify DATABASE_URL in server/.env
uvicorn app.main:app --reload
```

**Frontend terminal**

```bash
cd client
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally http://localhost:5173). The frontend API default is `http://127.0.0.1:8000`. API docs are available at http://127.0.0.1:8000/docs and the health check at http://127.0.0.1:8000/health.

## Active API routes

- `POST /api/v1/executions/run`
- `GET /api/v1/executions?limit=100&offset=0&search=&hallucination=all`
- `GET /api/v1/executions/{execution_id}`

Each successful generation is saved automatically to execution history. Dataset-save routes and the playground route/UI have been removed. The request no longer accepts reference context, and the result UI no longer displays evaluator configuration, flagged excerpt, context quote, or tag/metadata blocks.

## Important limitation

The evaluator now assesses the answer using the question and answer only. Without a separate authoritative source, it cannot prove factual correctness. Treat its verdict as an AI-generated estimate, not a source-verified fact check. Text file attachments are read in the browser and included in the question; PDF/binary extraction is not implemented.

## Verification run for this patch

- Frontend production build: passed.
- Frontend ESLint: passed.
- Backend schema tests: passed.
- FastAPI smoke test using mocked generation/evaluation responses and temporary SQLite: passed for run, persistence, history filtering, detail lookup, removed-field rejection, and 404 handling.

A live Groq call and connection to your local PostgreSQL instance must still be verified with the credentials and database on your machine.
