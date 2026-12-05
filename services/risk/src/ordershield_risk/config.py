from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service configuration, read from environment variables."""

    model_config = SettingsConfigDict(env_prefix="RISK_", extra="ignore")

    port: int = 8000
    log_level: str = "info"
