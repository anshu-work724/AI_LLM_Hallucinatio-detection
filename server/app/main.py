import re
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.router import api_router
from app.core.config import settings

app = FastAPI(
    title="LLM Hallucination Detection API",
    description="Generate tutoring answers, run an AI-based hallucination assessment, and keep execution history.",
    version="2.0.0",
)

# Accept comma- or pipe-separated values so common .env formatting mistakes do not break CORS.
origins = [origin.strip().rstrip("/") for origin in re.split(r"[,|]", settings.client_urls) if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
app.include_router(api_router, prefix="/api/v1")


@app.on_event("startup")
def startup_event():
    from app.db.init_db import init_db
    init_db()


@app.get("/", tags=["Health"])
def root():
    return {"message": "AI Hallucination Detection API is running", "docs": "/docs", "health": "/health"}


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}
