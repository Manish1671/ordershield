from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field

from ordershield_risk import __version__

DependencyStatus = Literal["up", "down"]


class HealthResponse(BaseModel):
    """Mirrors HealthResponseSchema in packages/shared."""

    status: Literal["ok", "degraded"]
    service: Literal["risk"] = "risk"
    version: str = __version__
    timestamp: str = Field(default_factory=lambda: datetime.now(UTC).isoformat())
    checks: dict[str, DependencyStatus] = Field(default_factory=dict)


def build_health(checks: dict[str, DependencyStatus] | None = None) -> HealthResponse:
    checks = checks or {}
    status: Literal["ok", "degraded"] = (
        "ok" if all(v == "up" for v in checks.values()) else "degraded"
    )
    return HealthResponse(status=status, checks=checks)
