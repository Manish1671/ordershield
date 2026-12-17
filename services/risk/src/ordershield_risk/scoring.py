"""Risk score: rules v1, optionally alongside or replaced by a trained RTO model.

The rules score is additive and explainable: every point comes with a reason a merchant can
read. Its weights are starting assumptions. The features computed here are stored with each
assessment and are what the trained model (see model.py / train.py) learns from.
"""

import re
from datetime import UTC, datetime, timedelta

from ordershield_risk.address import assess_address
from ordershield_risk.model import RtoModel
from ordershield_risk.schemas import (
    OutcomeStats,
    Reason,
    RiskBand,
    ScoreRequest,
    ScoreResponse,
)

MODEL_VERSION = "rules-v1"
BASE_SCORE = 10
LOW_MAX = 34
MEDIUM_MAX = 64

#: Prior RTO rate used to smooth small samples when the brand has no history of its own.
DEFAULT_PRIOR_RTO_RATE = 0.2
#: Pseudo-count of the prior: a pincode needs about this many outcomes to move far from it.
PRIOR_STRENGTH = 10
#: Fewer known outcomes than this and a pincode's own history is not used at all.
MIN_PINCODE_OUTCOMES = 5

IST = timedelta(hours=5, minutes=30)

_JUNK_NAME = re.compile(
    r"^\s*(test|abc|xyz|asdf\w*|na|n/?a|customer|user|aaa+|qwerty|null|none|\W*)\s*$",
    re.IGNORECASE,
)


def band_for(score: int) -> RiskBand:
    if score <= LOW_MAX:
        return "LOW"
    if score <= MEDIUM_MAX:
        return "MEDIUM"
    return "HIGH"


def smoothed_rto_rate(stats: OutcomeStats, prior: float) -> float:
    """Beta-binomial smoothing: small samples stay near the prior instead of swinging to 0/100%."""
    n = stats.delivered + stats.rto
    return (stats.rto + prior * PRIOR_STRENGTH) / (n + PRIOR_STRENGTH)


def phone_is_suspicious(phone_e164: str) -> bool:
    national = phone_e164[-10:]
    if len(set(national)) <= 2:
        return True
    if national in ("9876543210", "1234567890", "0123456789"):
        return True
    # Seven or more identical digits in a row, e.g. 9999999123.
    return re.search(r"(\d)\1{6,}", national) is not None


def name_is_suspicious(name: str | None) -> bool:
    if name is None:
        return False
    stripped = name.strip()
    return bool(_JUNK_NAME.match(stripped)) or len(stripped) < 3 or bool(re.search(r"\d", stripped))


def _placed_hour_ist(placed_at: str) -> int | None:
    try:
        ts = datetime.fromisoformat(placed_at.replace("Z", "+00:00"))
    except ValueError:
        return None
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    return (ts.astimezone(UTC) + IST).hour


def score_order(
    req: ScoreRequest, model: RtoModel | None = None, mode: str = "rules"
) -> ScoreResponse:
    """Scores an order. With a model in "shadow" mode the rules score is kept and the model's
    probability is recorded in the features; in "model" mode the probability (as %) is the score."""
    reasons: list[Reason] = []

    def add(code: str, message: str, weight: int) -> None:
        reasons.append(Reason(code=code, message=message, weight=weight))

    order, customer = req.order, req.customer
    rupees = order.amount_paise / 100

    # Payment method: COD buyers can refuse at the door; prepaid buyers have paid.
    if order.payment_method == "COD":
        add("COD", "Cash on delivery", 15)
    else:
        add("PREPAID", "Paid online", -10)

    if rupees >= 6000:
        add("HIGH_VALUE", f"High order value (₹{rupees:,.0f})", 15)
    elif rupees >= 3000:
        add("ELEVATED_VALUE", f"Above-average order value (₹{rupees:,.0f})", 8)

    quality = assess_address(req.address)
    if quality.score < 40:
        add("ADDRESS_POOR", f"Address is likely undeliverable (quality {quality.score}/100)", 25)
    elif quality.score < 70:
        add("ADDRESS_WEAK", f"Address is incomplete (quality {quality.score}/100)", 12)
    if any(i.code == "PINCODE_STATE_MISMATCH" for i in quality.issues):
        add("PINCODE_STATE_MISMATCH", "PIN code does not match the state", 10)

    # Customer history within this brand.
    if customer.prior_rto > 0:
        add(
            "CUSTOMER_PRIOR_RTO",
            f"Customer refused/returned {customer.prior_rto} earlier order(s)",
            min(40, 20 * customer.prior_rto),
        )
    elif customer.prior_delivered > 0:
        add(
            "CUSTOMER_TRUSTED",
            f"Customer accepted {customer.prior_delivered} earlier order(s)",
            -min(25, 10 + 5 * customer.prior_delivered),
        )
    elif customer.prior_orders == 0:
        add("NEW_CUSTOMER", "First order from this customer", 5)
    if customer.prior_cancelled >= 2:
        add("CUSTOMER_CANCELS", f"Customer cancelled {customer.prior_cancelled} earlier orders", 8)

    # Pincode history, smoothed toward the brand's own RTO rate.
    brand_n = req.brand_stats.delivered + req.brand_stats.rto
    prior = req.brand_stats.rto / brand_n if brand_n >= 30 else DEFAULT_PRIOR_RTO_RATE
    pin_n = req.pincode_stats.delivered + req.pincode_stats.rto
    pin_rate = smoothed_rto_rate(req.pincode_stats, prior)
    if pin_n >= MIN_PINCODE_OUTCOMES:
        if pin_rate >= max(0.35, prior * 1.5):
            add(
                "PINCODE_HIGH_RTO",
                f"High RTO history in PIN {req.address.pincode} ({pin_rate:.0%})",
                18,
            )
        elif pin_rate >= max(0.25, prior * 1.2):
            add(
                "PINCODE_ELEVATED_RTO",
                f"Above-average RTO in PIN {req.address.pincode} ({pin_rate:.0%})",
                8,
            )
        elif pin_n >= 20 and pin_rate <= prior * 0.6:
            add(
                "PINCODE_LOW_RTO",
                f"Low RTO history in PIN {req.address.pincode} ({pin_rate:.0%})",
                -5,
            )

    if phone_is_suspicious(customer.phone_e164):
        add("PHONE_SUSPICIOUS", "Phone number looks fake (repeated or sequential digits)", 25)
    if name_is_suspicious(customer.name):
        add("NAME_SUSPICIOUS", "Customer name looks like a placeholder", 15)
    if customer.email:
        add("HAS_EMAIL", "Customer gave an email address", -3)

    hour = _placed_hour_ist(order.placed_at)
    if hour is not None and 0 <= hour < 5:
        add("ODD_HOUR", "Placed between midnight and 5 AM IST", 5)

    score = max(0, min(100, BASE_SCORE + sum(r.weight for r in reasons)))
    reasons.sort(key=lambda r: -abs(r.weight))

    features: dict[str, float | int | str | bool | None] = {
        "amount_rupees": rupees,
        "is_cod": order.payment_method == "COD",
        "item_count": order.item_count,
        "address_quality": quality.score,
        "address_issue_count": len(quality.issues),
        "pincode_mismatch": any(i.code == "PINCODE_STATE_MISMATCH" for i in quality.issues),
        "customer_prior_orders": customer.prior_orders,
        "customer_prior_delivered": customer.prior_delivered,
        "customer_prior_rto": customer.prior_rto,
        "customer_prior_cancelled": customer.prior_cancelled,
        "pincode_outcomes": pin_n,
        "pincode_rto_rate_smoothed": round(pin_rate, 4),
        "brand_rto_prior": round(prior, 4),
        "phone_suspicious": phone_is_suspicious(customer.phone_e164),
        "name_suspicious": name_is_suspicious(customer.name),
        "has_email": customer.email is not None,
        "placed_hour_ist": hour,
        "pincode_prefix": req.address.pincode[:3],
    }
    model_version = MODEL_VERSION
    if model is not None and mode in ("shadow", "model"):
        probability = model.probability(features)
        features["rules_score"] = score
        features["model_rto_probability"] = round(probability, 4)
        features["model_version"] = model.version
        if mode == "model":
            score = max(0, min(100, round(probability * 100)))
            model_version = model.version
            reasons.insert(
                0,
                Reason(
                    code="MODEL_ESTIMATE",
                    message=f"Model estimate: {probability:.0%} chance of RTO",
                    weight=0,
                ),
            )
    return ScoreResponse(
        score=score,
        band=band_for(score),
        reasons=reasons,
        address_quality=quality,
        features=features,
        model_version=model_version,
    )
