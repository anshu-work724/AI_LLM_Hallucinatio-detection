# Project Context Window: LLM Hallucination Detection Workspace

> **Purpose of this document**: A self-contained, high-density technical brief designed to give any AI agent or engineer complete situational awareness of the repository—its objective, runtime architecture, tech stack, data contracts, key functions, database schema, UI behavior, and known limitations/quirks.

---

## 1. Project Overview & Objective

**Name**: LLM Hallucination Detection Workspace (`LLM Hallucination Detection API` v2.0.0 / `LLM Hallucination Workspace`)  
**Workspace Root**: `/media/dev-anshu/Linux data drive/AI Hallucination`

### Core Objective
Provide an end-to-end web workspace for:
1. Submitting a user question (optionally enriched with a client-side text file attachment).
2. Generating a tutoring-style answer using a Groq-hosted LLM (`generate_answer`).
3. Running a **second, context-free LLM judge call** (`evaluate_answer`) to heuristically assess whether the generated answer exhibits signs of hallucination.
4. Automatically persisting every execution (question, answer, model, verdict, explanation, confidence, latency, and generation token usage) to a relational database.
5. Searching, filtering, and reopening past executions from an execution history sidebar/view.

> [!IMPORTANT]
> **Critical Domain Limitation (Context-Free Evaluation)**  
> As of v2.0.0, the public API and UI **do not accept external reference context** (`reference_context` was removed from `RunRequest`). The evaluator assesses only `(question, answer)` for relevance, internal consistency, overconfident claims, invented specifics, and implausibility. Verdicts (`is_hallucination: true | false | null`) are **AI-generated heuristic estimates**, not source-verified fact checks.

---

## 2. Tech Stack

### Backend (`server/`)
| Layer | Technology / Package | Version / Constraint | Purpose |
| :--- | :--- | :--- | :--- |
| Language | Python | 3.11+ (3.12 supported) | Backend runtime |
| Web Framework | FastAPI | `>=0.115,<1.0` | REST API, OpenAPI docs, Pydantic validation |
| ASGI Server | Uvicorn (`standard`) | `>=0.30` | Local/production ASGI serving |
| LLM Provider | `groq` SDK | `>=0.11` | Chat completions for both generation & evaluation |
| ORM / DB | SQLAlchemy 2.0 | `>=2.0` | Declarative ORM (`Execution`), session management |
| Postgres Driver | `psycopg[binary]` | `>=3.2` | PostgreSQL connectivity (SQLite used by default in dev) |
| Config / Env | `pydantic-settings`, `python-dotenv` | `>=2.4`, `>=1.0` | `.env` loading via `Settings` |
| Testing / HTTP | `pytest`, `httpx` | `>=8.0`, `>=0.27` | Schema tests & FastAPI TestClient/smoke tests |

### Frontend (`client/`)
| Layer | Technology / Package | Version | Purpose |
| :--- | :--- | :--- | :--- |
| UI Library | React / ReactDOM | `^19.2.8` | Component rendering |
| Build Tool | Vite (`@vitejs/plugin-react`) | `^8.3.0` | Dev server & production bundler |
| Styling | Tailwind CSS (`@tailwindcss/vite`) | `^4.3.3` | Utility-first styling (`@import "tailwindcss";`) |
| Markdown | `react-markdown`, `remark-gfm` | `^10.1.0`, `^4.0.1` | Rendering LLM markdown answers + GFM tables |
| Icons | `lucide-react` | `^1.48.0` | UI iconography |
| Linting | ESLint (`eslint-plugin-react-hooks`, `react-refresh`) | `^10.10.0` | JS/JSX static checks |

### Workspace Tooling
- `.vscode/mcp.json`: Configures stdio MCP servers `appmap` and `appmap-gold-traces` pointing to `${userHome}/.appmap/bin/appmap`.

---

## 3. Repository Map

```text
AI Hallucination/
├── README.md                          # Top-level guide, run instructions, active routes, limitations
├── .vscode/mcp.json                   # AppMap MCP server config
├── client/
│   ├── .env.development               # VITE_API_BASE_URL=http://127.0.0.1:8000
│   ├── README.md                      # Frontend startup & attachment constraints
│   ├── package.json                   # Scripts: dev, build, lint, preview
│   ├── vite.config.js                 # Vite + @tailwindcss/vite plugin
│   ├── eslint.config.js               # Flat ESLint config for JS/JSX
│   ├── index.html                     # HTML shell mounting #root -> /src/main.jsx
│   └── src/
│       ├── main.jsx                   # React StrictMode root render
│       ├── App.jsx                    # Thin wrapper rendering <AIChat />
│       ├── App.css                    # Empty
│       ├── index.css                  # Tailwind CSS import + Manrope font + .trace-markdown styles
│       └── UI/
│           └── AIChat.jsx             # Complete workspace & history UI (556 lines)
└── server/
    ├── README.md                      # Backend setup, API contract, legacy DB compatibility notes
    ├── requirements.txt               # Python dependencies
    ├── .env                           # Local environment variables (GROQ_API_KEY, DATABASE_URL, etc.)
    ├── hallucination.db               # Local SQLite database file
    ├── tests/
    │   └── test_schemas.py            # Pytest unit tests for RunRequest validation
    └── app/
        ├── __init__.py
        ├── main.py                    # FastAPI instance, CORS, startup init_db(), /, /health
        ├── core/
        │   ├── __init__.py
        │   └── config.py              # Pydantic BaseSettings -> global `settings`
        ├── api/
        │   ├── __init__.py
        │   └── router.py              # /api/v1 execution routes
        ├── db/
        │   ├── __init__.py
        │   ├── session.py             # SQLAlchemy engine, SessionLocal, Base, get_db()
        │   └── init_db.py             # Base.metadata.create_all(bind=engine)
        ├── models/
        │   ├── __init__.py            # Re-exports Execution
        │   └── execution.py           # Execution ORM model (table: executions)
        ├── schemas/
        │   ├── __init__.py
        │   └── execution.py           # RunRequest, EvaluationResult, ExecutionOut
        └── services/
            ├── __init__.py
            ├── execution_service.py   # Orchestrates generation -> evaluation -> DB persistence
            ├── llm_service.py         # Groq client creation & answer generation
            └── evaluation_service.py  # Groq LLM-as-a-judge evaluation & JSON extraction
```

---

## 4. System Architecture & End-to-End Flow

```mermaid
flowchart LR
    U["User Browser (AIChat.jsx)"] -->|"POST /api/v1/executions/run\n{question, model}"| R["FastAPI Router (router.py)"]
    U -->|"GET /api/v1/executions\nGET /api/v1/executions/{id}"| R
    R -->|"Validate RunRequest\n(extra='forbid')"| ES["execution_service.run_execution()"]
    ES -->|"1. generate_answer()"| LLM["llm_service (Groq SDK)"]
    LLM -->|"answer + token usage"| ES
    ES -->|"2. evaluate_answer()\n(try/except -> fallback 'failed')"| EV["evaluation_service (Groq SDK)"]
    EV -->|"EvaluationResult\n(status, verdict, explanation, confidence)"| ES
    ES -->|"3. Insert & commit Execution"| DB[("SQLAlchemy DB\nSQLite / PostgreSQL")]
    R -->|"ExecutionOut JSON"| U
```

### Detailed Request Lifecycle (`POST /api/v1/executions/run`)
1. **Frontend Input Assembly** (`handleRunEvaluation` in `client/src/UI/AIChat.jsx`):
   - Trims `question`. If an allowed text-based file is attached (`attachedFile`), appends `\n\nAttached document (${attachedFile.name}):\n${attachedFile.text}` directly into `fullQuestion`.
   - Enforces `fullQuestion.length <= 30000`.
   - Sends JSON `{ question: fullQuestion, model: selectedModel.id }`.
2. **Schema Validation** (`RunRequest` in `server/app/schemas/execution.py`):
   - Rejects unknown fields (`ConfigDict(extra="forbid")`), blank/whitespace-only questions, or questions exceeding `settings.max_question_chars` (`30000`).
3. **Answer Generation** (`generate_answer` in `server/app/services/llm_service.py`):
   - Uses `payload.model or settings.default_generation_model` (default `"openai/gpt-oss-20b"`).
   - Calls `client.chat.completions.create(...)` with a tutoring system prompt instructing the model not to invent facts/citations/dates/policies/statistics and to state uncertainty.
   - Extracts `answer` and `usage` (`prompt_tokens` -> `input_tokens`, `completion_tokens` -> `output_tokens`, `total_tokens`).
   - *Failure behavior*: Missing `GROQ_API_KEY` raises `LLMConfigurationError` (HTTP `503`); `GroqError` rolls back DB and returns HTTP `502`. Nothing is persisted if generation fails.
4. **Hallucination Evaluation** (`evaluate_answer` in `server/app/services/evaluation_service.py`):
   - Always uses `settings.default_evaluation_model` (default `"openai/gpt-oss-20b"`), independent of user-selected generation model.
   - Calls Groq with `temperature=0` and `response_format={"type": "json_object"}`.
   - Parses JSON via `_extract_json()`, sanitizing `status` (`"completed"` or `"inconclusive"`), `is_hallucination` (strict `bool` or forced `None` + `"inconclusive"`), `confidence` (`0 <= float <= 1` or `None`), and `explanation`.
   - *Resilience*: Wrapped in `try/except Exception` inside `run_execution()`. If evaluation throws, `run_execution()` does **not** discard the generated answer; it records `status="failed"`, `is_hallucination=None`, `confidence=None`, and an error explanation referencing the exception class name.
5. **Persistence & Response**:
   - Computes total `duration_ms` across both LLM calls via `time.perf_counter()`.
   - Writes an `Execution` row (setting `estimated_cost_usd=None` and legacy NOT NULL fields) and returns `ExecutionOut`.
   - Frontend normalizes the response (`normalizeExecution`), renders the output/evaluation/telemetry, and calls `refreshHistory()`.

---

## 5. API Contract & Configuration

### Endpoints (`server/app/main.py` & `server/app/api/router.py`)
| Method & Path | Query / Body | Response | Notes |
| :--- | :--- | :--- | :--- |
| `GET /` | — | `{"message": ..., "docs": "/docs", "health": "/health"}` | Root metadata |
| `GET /health` | — | `{"status": "ok"}` | Health check |
| `POST /api/v1/executions/run` | `RunRequest`: `{"question": str, "model"?: str \| null}` | `ExecutionOut` | Errors: `422` validation, `503` missing API key, `502` `GroqError`, `500` unexpected |
| `GET /api/v1/executions` | `limit` (1–200, default 50), `offset` (>=0, default 0), `search` (max 500 chars), `hallucination` (`all\|true\|false\|inconclusive\|failed`) | `list[ExecutionOut]` | Case-insensitive substring match on `question` or `answer`; ordered by `created_at` DESC |
| `GET /api/v1/executions/{execution_id}` | Path `execution_id: str` | `ExecutionOut` | `404` if not found |

### Environment Configuration
- **Backend** (`Settings` in `server/app/core/config.py`, loaded from `server/.env`):
  - `app_name`: `"LLM Hallucination Detection API"`
  - `environment`: `"development"`
  - `database_url`: `"sqlite:///./hallucination.db"` (override for PostgreSQL, e.g. `postgresql+psycopg://...`)
  - `groq_api_key`: `""` (required for live calls)
  - `default_generation_model`: `"openai/gpt-oss-20b"`
  - `default_evaluation_model`: `"openai/gpt-oss-20b"`
  - `client_urls`: `"http://localhost:5173,http://127.0.0.1:5173"` (split on `,` or `|` in `main.py` for CORS)
  - `max_question_chars`: `30000`
- **Frontend** (`client/.env.development`):
  - `VITE_API_BASE_URL`: `http://127.0.0.1:8000` (read in `AIChat.jsx` as `API_BASE`, trailing slashes stripped).

---

## 6. Database Schema (`Execution` Model)

Defined in [execution.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/models/execution.py), table name `executions`:

| Column | Type | Nullable / Default | Exposed in `ExecutionOut`? | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String(36)` | PK, UUID4 string | Yes | Generated via `uuid.uuid4()` |
| `question` | `Text` | `nullable=False` | Yes | Includes attached file text if uploaded |
| `reference_context` | `Text` | `nullable=False, default=""` | **No** | Legacy NOT NULL column kept for older DB compatibility |
| `answer` | `Text` | `nullable=False` | Yes | Generated LLM output |
| `generation_model` | `String(160)` | `nullable=False` | Yes | Model used for `generate_answer` |
| `evaluation_model` | `String(160)` | `nullable=False, default=""` | **No** | Legacy NOT NULL column |
| `evaluation_method` | `String(50)` | `nullable=False, default="llm_judge"` | **No** | Legacy NOT NULL column |
| `evaluation_status` | `String(30)` | `nullable=False, default="inconclusive"` | Yes | `"completed"`, `"inconclusive"`, or `"failed"` |
| `is_hallucination` | `Boolean` | `nullable=True` | Yes | `True`, `False`, or `None` |
| `explanation` | `Text` | `nullable=True` | Yes | Judge reasoning or failure message |
| `confidence` | `Float` | `nullable=True` | Yes | Normalized to `[0.0, 1.0]` or `None` |
| `duration_ms` | `Integer` | `nullable=True` | Yes | Total wall-clock ms for generation + evaluation |
| `total_tokens` | `Integer` | `nullable=True` | Yes | Generation call `total_tokens` |
| `input_tokens` | `Integer` | `nullable=True` | Yes | Generation call `prompt_tokens` |
| `output_tokens` | `Integer` | `nullable=True` | Yes | Generation call `completion_tokens` |
| `estimated_cost_usd` | `Float` | `nullable=True` | Yes | Currently always saved as `None` |
| `created_at` | `DateTime(timezone=True)` | `default=utc_now, nullable=False` | Yes | UTC timestamp |

> [!NOTE]
> `init_db()` calls `Base.metadata.create_all(bind=engine)` on FastAPI startup (`@app.on_event("startup")`). It creates missing tables but does **not** alter existing columns or drop legacy tables (e.g., older `dataset_records` tables remain untouched).

---

## 7. Important Code Symbols & Responsibilities

### Backend (`server/app/`)
- **`startup_event()`** ([main.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/main.py#L25-L28)): Initializes database tables on startup.
- **`get_db()`** ([session.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/db/session.py#L23-L28)): Request-scoped SQLAlchemy session dependency with `autoflush=False, autocommit=False`.
- **`RunRequest` / `EvaluationResult` / `ExecutionOut`** ([execution.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/schemas/execution.py#L6-L46)): Pydantic v2 contracts; `RunRequest.question_must_not_be_blank` strips whitespace and rejects empty strings.
- **`create_execution()`, `list_executions()`, `get_execution()`** ([router.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/api/router.py#L14-L60)): FastAPI endpoints under `/api/v1`. Note `list_executions` filters `hallucination == "true"`/`"false"` only where `evaluation_status == "completed"`.
- **`run_execution(db, payload)`** ([execution_service.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/services/execution_service.py#L9-L48)): Core pipeline coordinating generation, fault-tolerant evaluation, timing, and persistence.
- **`get_client()`, `generate_answer(question, model)`** ([llm_service.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/services/llm_service.py#L9-L39)): Instantiates `Groq(api_key=...)` (raising `LLMConfigurationError` if unset) and calls chat completions.
- **`_extract_json(content)`, `evaluate_answer(question, answer, model)`** ([evaluation_service.py](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/server/app/services/evaluation_service.py#L8-L82)): Strips markdown code fences or slices `{...}` to parse strict JSON from the judge LLM, then validates and coerces fields into `EvaluationResult`.

### Frontend (`client/src/UI/AIChat.jsx`)
- **Constants**:
  - `MAX_ATTACHMENT_CHARS = 15000` (and 1 MB max file size).
  - `AVAILABLE_MODELS`: `openai/gpt-oss-20b` ("GPT-OSS 20B"), `openai/gpt-oss-120b` ("GPT-OSS 120B"), `qwen/qwen3.8-27b` ("Qwen 3.8 27B").
- **Helpers**:
  - `normalizeExecution(record)` ([L42-L60](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/client/src/UI/AIChat.jsx#L42-L60)): Adapts flat `ExecutionOut` fields into `evaluation` and `metrics` sub-objects.
  - `apiFetch(path, options)` ([L92-L117](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/client/src/UI/AIChat.jsx#L92-L117)): Wrapper around `fetch` with network-unreachable error formatting and JSON/text parsing.
  - `errorMessage(error, fallback)` ([L83-L90](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/client/src/UI/AIChat.jsx#L83-L90)): Formats FastAPI string or list `detail` payloads.
- **UI Components**:
  - `TelemetryPill`, `SectionHeader`, `ModelSelector`, `ResultBadge` (maps `status` + `is_hallucination` to styled status pills), `MarkdownContent` (`ReactMarkdown` + `remarkGfm`), `ExecutionList`.
- **`AIChat` (Default Export)** ([L281-L556](file:///media/dev-anshu/Linux%20data%20drive/AI%20Hallucination/client/src/UI/AIChat.jsx#L281-L556)):
  - Manages two top-level views (`activeView`: `"workspace"` | `"history"`), collapsible Input/Output/Evaluation panels, attachment reading (`handleAttachmentChange`), run submission (`handleRunEvaluation`), history selection (`handleSelectExecution`), and clipboard/fullscreen controls.

---

## 8. Key Caveats, Quirks & Things to Know Before Editing

1. **Removed Features Must Stay Removed (Unless Explicitly Re-added)**:
   - `RunRequest` uses `extra="forbid"`; `test_schemas.py` explicitly tests that `reference_context` is rejected.
   - Dataset-save endpoints, playground UI/routes, flagged excerpts, context quotes, and tag/metadata blocks were intentionally stripped in v2.0.0.
2. **Evaluation Model Is Backend-Fixed**:
   - The frontend `ModelSelector` only sets `generation_model` (`payload.model`). `evaluation_model` is always read from `settings.default_evaluation_model`.
3. **Token & Cost Metrics Scope**:
   - Only the **generation** call's token usage is stored (`input_tokens`, `output_tokens`, `total_tokens`); the evaluation judge call's tokens are not added.
   - `estimated_cost_usd` is always `None`, so the UI telemetry pill currently renders `"Unavailable"`.
4. **History Filtering Is Triggered Manually**:
   - In `AIChat.jsx`, changing `historySearch` or `historyFilter` updates React state and recreates `refreshHistory`, but does not auto-fetch; the user must press `Enter` in the search input or click `"Apply filters"`. Initial mount fetches `limit=100, offset=0, search="", hallucination="all"`.
5. **Client-Side Attachment Behavior**:
   - Only text extensions (`.txt`, `.md`, `.csv`, `.json`, `.py`, `.js`, `.jsx`, `.ts`, `.tsx`, `.html`, `.css`, `.xml`, `.yaml`, `.yml`, `.log`) up to 1 MB / 15,000 chars are accepted via `file.text()`. No PDF/DOCX/binary parsing exists.
   - Because attached text is concatenated into `question`, reopening a historical execution puts the full concatenated text back into the `question` textarea (`attachedFile` is reset to `null`).
6. **SQLAlchemy Engine Pool Settings**:
   - `server/app/db/session.py` passes `pool_size=5, max_overflow=10, pool_pre_ping=True` unconditionally to `create_engine(settings.database_url, ...)`, designed primarily with PostgreSQL in mind alongside local SQLite usage.
7. **Current Test Coverage**:
   - `server/tests/test_schemas.py` covers 3 `RunRequest` validation unit tests. There is no automated frontend unit/E2E test suite—frontend verification relies on `npm run build` and `npm run lint`.

---

## 9. Common Developer Commands

### Backend (`server/`)
```bash
cd server
source .venv/bin/activate
uvicorn app.main:app --reload       # API on http://127.0.0.1:8000 (/docs, /health)
pytest                              # Run schema unit tests
```

### Frontend (`client/`)
```bash
cd client
npm run dev                         # Vite dev server (default http://localhost:5173)
npm run lint                        # ESLint check
npm run build                       # Production bundle check
```
