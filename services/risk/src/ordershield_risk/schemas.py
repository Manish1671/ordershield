"""Request/response models for the scoring API. Mirrored by zod schemas in packages/shared."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

RiskBand = Literal["LOW", "MEDIUM", "HIGH"]


class CamelModel(BaseModel):
    """JSON uses camelCase (the TS side); Python uses snake_case."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class AddressIn(CamelModel):
    line1: str
    line2: str | None = None
    landmark: str | None = None
    city: str
    state: str
    pincode: str = Field(pattern=r"^\d{6}$")


class OrderIn(CamelModel):
    amount_paise: int = Field(ge=0)
    payment_method: Literal["COD", "PREPAID"]
    item_count: int = Field(ge=1)
    placed_at: str


class CustomerIn(CamelModel):
    phone_e164: str
    name: str | None = None
    email: str | None = None
    prior_orders: int = Field(default=0, ge=0)
    prior_delivered: int = Field(default=0, ge=0)
    prior_rto: int = Field(default=0, ge=0)
    prior_cancelled: int = Field(default=0, ge=0)


class OutcomeStats(CamelModel):
    """Known outcomes (delivered vs RTO) for a group of past orders."""

    delivered: int = Field(default=0, ge=0)
    rto: int = Field(default=0, ge=0)


class ScoreRequest(CamelModel):
    order: OrderIn
    customer: CustomerIn
    address: AddressIn
    pincode_stats: OutcomeStats = OutcomeStats()
    brand_stats: OutcomeStats = OutcomeStats()


class Reason(CamelModel):
    code: str
    message: str
    weight: int


class AddressIssue(CamelModel):
    code: str
    message: str
    penalty: int
    #: Short instruction for the customer, shown on the "fix your address" page.
    suggestion: str


class AddressQuality(CamelModel):
    score: int = Field(ge=0, le=100)
    issues: list[AddressIssue]


class ScoreResponse(CamelModel):
    score: int = Field(ge=0, le=100)
    band: RiskBand
    reasons: list[Reason]
    address_quality: AddressQuality
    #: Inputs the score was computed from; stored for audit and as ML training data.
    features: dict[str, float | int | str | bool | None]
    model_version: str
