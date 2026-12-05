from fastapi import FastAPI

from ordershield_risk import __version__
from ordershield_risk.health import HealthResponse, build_health

app = FastAPI(
    title="OrderShield Risk Service",
    version=__version__,
    description="Order risk scoring and address quality. Rules first, ML later.",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return build_health()
