from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "LLM Hallucination Detection API"
    environment: str = "development"
    database_url: str = "sqlite:///./hallucination.db"
    groq_api_key: str = ""
    default_generation_model: str = "openai/gpt-oss-20b"
    default_evaluation_model: str = "openai/gpt-oss-20b"
    client_urls: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_question_chars: int = 30000

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
