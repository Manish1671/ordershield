from fastapi import FastAPI

from ordershield_risk import __version__
from ordershield_risk.address import assess_address
from ordershield_risk.health import HealthResponse, build_health
from ordershield_risk.schemas import AddressIn, AddressQuality, ScoreRequest, ScoreResponse
from ordershield_risk.scoring import score_order

app = FastAPI(
    title="OrderShield Risk Service",
    version=__version__,
    description="Order risk scoring and address quality. Rules first, ML later.",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return build_health()


@app.post("/v1/score", response_model=ScoreResponse, response_model_by_alias=True)
def score(req: ScoreRequest) -> ScoreResponse:
    """Scores one order 0-100 with reasons, address quality and the features used."""
    return score_order(req)


@app.post("/v1/address-quality", response_model=AddressQuality, response_model_by_alias=True)
def address_quality(address: AddressIn) -> AddressQuality:
    """Address completeness only (used live on the customer's edit-address page)."""
    return assess_address(address)
