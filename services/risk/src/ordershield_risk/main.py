import logging
from typing import Any

from fastapi import FastAPI

from ordershield_risk import __version__
from ordershield_risk.address import assess_address
from ordershield_risk.config import Settings
from ordershield_risk.health import HealthResponse, build_health
from ordershield_risk.model import RtoModel
from ordershield_risk.schemas import AddressIn, AddressQuality, ScoreRequest, ScoreResponse
from ordershield_risk.scoring import MODEL_VERSION, score_order

logger = logging.getLogger("ordershield_risk")
settings = Settings()


def load_model(s: Settings) -> RtoModel | None:
    """Loads the configured model; a configured but unreadable model is a startup error."""
    if s.model_mode == "rules":
        return None
    if not s.model_path:
        raise RuntimeError(f"RISK_MODEL_MODE={s.model_mode} needs RISK_MODEL_PATH")
    model = RtoModel.load(s.model_path)
    logger.info("Loaded RTO model %s (%s mode)", model.version, s.model_mode)
    return model


model = load_model(settings)

app = FastAPI(
    title="OrderShield Risk Service",
    version=__version__,
    description="Order risk scoring (rules + trained RTO model) and address quality.",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return build_health()


@app.post("/v1/score", response_model=ScoreResponse, response_model_by_alias=True)
def score(req: ScoreRequest) -> ScoreResponse:
    """Scores one order 0-100 with reasons, address quality and the features used."""
    return score_order(req, model, settings.model_mode)


@app.post("/v1/address-quality", response_model=AddressQuality, response_model_by_alias=True)
def address_quality(address: AddressIn) -> AddressQuality:
    """Address completeness only (used live on the customer's edit-address page)."""
    return assess_address(address)


@app.get("/v1/model")
def model_info() -> dict[str, Any]:
    """Which scorer is active, and the loaded model's training metadata and metrics."""
    return {
        "mode": settings.model_mode,
        "rulesVersion": MODEL_VERSION,
        "model": None if model is None else {"version": model.version, **model.info},
    }
