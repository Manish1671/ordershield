from typing import Any

from fastapi.testclient import TestClient

from ordershield_risk.main import app
from ordershield_risk.schemas import OutcomeStats, ScoreRequest
from ordershield_risk.scoring import band_for, phone_is_suspicious, score_order, smoothed_rto_rate

client = TestClient(app)


def request(**overrides: Any) -> ScoreRequest:
    body: dict[str, Any] = {
        "order": {
            "amountPaise": 129900,
            "paymentMethod": "PREPAID",
            "itemCount": 1,
            "placedAt": "2026-12-17T06:00:00Z",
        },
        "customer": {"phoneE164": "+919812345678", "name": "Asha Verma", "email": "a@example.test"},
        "address": {
            "line1": "Flat 302, Shanti Residency",
            "line2": "Koregaon Park",
            "city": "Pune",
            "state": "Maharashtra",
            "pincode": "411001",
        },
    }
    for key, value in overrides.items():
        if isinstance(value, dict) and isinstance(body.get(key), dict):
            body[key] = {**body[key], **value}
        else:
            body[key] = value
    return ScoreRequest.model_validate(body)


def codes(req: ScoreRequest) -> set[str]:
    return {r.code for r in score_order(req).reasons}


def test_clean_prepaid_order_is_low_risk() -> None:
    res = score_order(request())
    assert res.band == "LOW"
    assert res.model_version == "rules-v1"
    assert res.features["is_cod"] is False


def test_cod_bad_address_fake_phone_is_high_risk_with_reasons() -> None:
    res = score_order(
        request(
            order={"paymentMethod": "COD", "amountPaise": 650000},
            customer={"phoneE164": "+919999999999", "name": "test", "email": None},
            address={"line1": "mandir ke paas", "line2": None},
        )
    )
    assert res.band == "HIGH"
    assert res.score >= 90
    found = {r.code for r in res.reasons}
    assert {"COD", "HIGH_VALUE", "ADDRESS_POOR", "PHONE_SUSPICIOUS", "NAME_SUSPICIOUS"} <= found
    # Reasons are sorted by impact, biggest first.
    weights = [abs(r.weight) for r in res.reasons]
    assert weights == sorted(weights, reverse=True)


def test_customer_history_moves_the_score() -> None:
    base = score_order(request(order={"paymentMethod": "COD"})).score
    rto = score_order(
        request(order={"paymentMethod": "COD"}, customer={"priorOrders": 2, "priorRto": 2})
    )
    trusted = score_order(
        request(order={"paymentMethod": "COD"}, customer={"priorOrders": 3, "priorDelivered": 3})
    )
    assert rto.score > base > trusted.score
    assert "CUSTOMER_PRIOR_RTO" in {r.code for r in rto.reasons}


def test_pincode_history_needs_enough_outcomes() -> None:
    few = request(pincodeStats={"delivered": 0, "rto": 3})
    assert "PINCODE_HIGH_RTO" not in codes(few)
    many = request(pincodeStats={"delivered": 10, "rto": 20})
    assert "PINCODE_HIGH_RTO" in codes(many)
    good = request(
        pincodeStats={"delivered": 60, "rto": 1}, brandStats={"delivered": 80, "rto": 20}
    )
    assert "PINCODE_LOW_RTO" in codes(good)


def test_smoothing_and_bands() -> None:
    assert smoothed_rto_rate(OutcomeStats(delivered=0, rto=0), 0.2) == 0.2
    assert 0.2 < smoothed_rto_rate(OutcomeStats(delivered=0, rto=2), 0.2) < 0.4
    assert band_for(0) == "LOW" and band_for(34) == "LOW"
    assert band_for(35) == "MEDIUM" and band_for(64) == "MEDIUM"
    assert band_for(65) == "HIGH"


def test_phone_checks() -> None:
    assert phone_is_suspicious("+919999999999")
    assert phone_is_suspicious("+919876543210")
    assert phone_is_suspicious("+919111111112")
    assert not phone_is_suspicious("+919812345678")


def test_odd_hour_uses_ist() -> None:
    # 20:00 UTC = 01:30 IST
    assert "ODD_HOUR" in codes(request(order={"placedAt": "2026-12-17T20:00:00Z"}))
    assert "ODD_HOUR" not in codes(request(order={"placedAt": "2026-12-17T06:00:00Z"}))


def test_http_score_endpoint_uses_camel_case() -> None:
    body = request().model_dump(by_alias=True)
    res = client.post("/v1/score", json=body)
    assert res.status_code == 200
    data = res.json()
    assert set(data) >= {"score", "band", "reasons", "addressQuality", "features", "modelVersion"}


def test_http_rejects_bad_pincode() -> None:
    body = request().model_dump(by_alias=True)
    body["address"]["pincode"] = "12AB"
    assert client.post("/v1/score", json=body).status_code == 422


def test_http_address_quality() -> None:
    res = client.post(
        "/v1/address-quality",
        json={"line1": "near bus stand", "city": "Patna", "state": "Bihar", "pincode": "800001"},
    )
    assert res.status_code == 200
    assert res.json()["score"] < 70
