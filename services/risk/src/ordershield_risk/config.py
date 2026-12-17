from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service configuration, read from environment variables."""

    model_config = SettingsConfigDict(env_prefix="RISK_", extra="ignore")

    port: int = 8000
    log_level: str = "info"
    #: Trained RTO model file (JSON from `python -m ordershield_risk.train`). Optional.
    model_path: str | None = None
    #: rules: rules score only. shadow: rules score, model probability recorded alongside.
    #: model: the model's probability becomes the score (rules reasons still explain it).
    model_mode: Literal["rules", "shadow", "model"] = "rules"
