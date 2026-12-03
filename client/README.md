# LLM Hallucination Workspace

## Start the frontend

```bash
npm install
cp .env.development .env.local  # optional; .env.development is already read by Vite in development
npm run dev
```

The frontend expects FastAPI at `http://127.0.0.1:8000` by default. Override it with `VITE_API_BASE_URL` in a local Vite environment file if needed. Start the backend separately from `server/` using `uvicorn app.main:app --reload`.

The attachment control accepts text-based files up to 1 MB, with at most 15,000 characters included in the prompt. PDF and binary-document extraction is not implemented.
