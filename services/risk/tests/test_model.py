import json
import math
import random
from datetime import UTC, datetime, timedelta

import pytest

from ordershield_risk.model import FEATURE_NAMES, RtoModel, feature_vector
from ordershield_risk.schemas import ScoreRequest
from ordershield_risk.scoring import score_order


def _features(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "amount_rupees": 999.0,
        "is_cod": True,
        "item_count": 1,
        "address_quality": 90,
        "address_issue_count": 0,
        "pincode_mismatch": False,
        "customer_prior_orders": 0,
        "customer_prior_delivered": 0,
        "customer_prior_rto": 0,
        "customer_prior_cancelled": 0,
        "pincode_outcomes": 0,
        "pincode_rto_rate_smoothed": 0.2,
        "phone_suspicious": False,
        "name_suspicious": False,
        "has_email": False,
        "placed_hour_ist": 14,
    }
    base.update(overrides)
    return base


def _toy_model() -> RtoModel:
    n = len(FEATURE_NAMES)
    coef = [0.0] * n
    coef[FEATURE_NAMES.index("phone_suspicious")] = 2.0
    coef[FEATURE_NAMES.index("is_cod")] = 0.5
    return RtoModel(
        version="toy",
        feature_names=FEATURE_NAMES,
        mean=tuple([0.0] * n),
        scale=tuple([1.0] * n),
        coef=tuple(coef),
        intercept=-2.0,
        info={},
    )


def test_feature_vector_is_ordered_and_bounded() -> None:
    x = feature_vector(_features(customer_prior_rto=9, placed_hour_ist=2))  # type: ignore[arg-type]
    assert len(x) == len(FEATURE_NAMES)
    named = dict(zip(FEATURE_NAMES, x, strict=True))
    assert named["prior_rto"] == 3.0
    assert named["odd_hour"] == 1.0
    assert named["log_amount"] == pytest.approx(math.log1p(999))
    assert named["address_quality"] == pytest.approx(0.9)


def test_probability_and_json_round_trip() -> None:
    model = _toy_model()
    risky = model.probability(_features(phone_suspicious=True))  # type: ignore[arg-type]
    safe = model.probability(_features())  # type: ignore[arg-type]
    assert 0 < safe < risky < 1
    again = RtoModel.from_json(json.loads(json.dumps(model.to_json())))
    assert again.probability(_features()) == pytest.approx(safe)  # type: ignore[arg-type]


def test_model_file_must_match_features() -> None:
    data = _toy_model().to_json()
    data["featureNames"] = data["featureNames"][:-1]
    with pytest.raises(ValueError, match="feature set"):
        RtoModel.from_json(data)


REQ = ScoreRequest.model_validate(
    {
        "order": {
            "amountPaise": 99_900,
            "paymentMethod": "COD",
            "itemCount": 1,
            "placedAt": "2026-12-17T08:00:00Z",
        },
        "customer": {"phoneE164": "+919999999999", "name": "Asha Verma"},
        "address": {
            "line1": "Flat 4, Green Apartments",
            "line2": "MG Road",
            "city": "Pune",
            "state": "Maharashtra",
            "pincode": "411001",
        },
    }
)


def test_shadow_mode_keeps_rules_score_and_records_probability() -> None:
    rules = score_order(REQ)
    shadow = score_order(REQ, _toy_model(), "shadow")
    assert shadow.score == rules.score
    assert shadow.model_version == rules.model_version
    assert 0 < float(shadow.features["model_rto_probability"] or 0) < 1  # type: ignore[arg-type]


def test_model_mode_scores_with_the_probability() -> None:
    res = score_order(REQ, _toy_model(), "model")
    p = float(res.features["model_rto_probability"] or 0)  # type: ignore[arg-type]
    assert res.score == round(p * 100)
    assert res.model_version == "toy"
    assert res.reasons[0].code == "MODEL_ESTIMATE"


def test_train_learns_signal_and_reports_held_out_metrics() -> None:
    pytest.importorskip("sklearn")
    from ordershield_risk.train import Row, train

    rng = random.Random(7)
    start = datetime(2026, 11, 1, tzinfo=UTC)
    rows = []
    for i in range(1200):
        fake = rng.random() < 0.15
        cod = rng.random() < 0.7
        p = 0.05 + (0.6 if fake else 0) + (0.1 if cod else 0)
        rto = rng.random() < p
        f = _features(phone_suspicious=fake, is_cod=cod)
        rows.append(
            Row(
                features=f,
                rules_score=40.0 if fake else 20.0,
                rto=rto,  # type: ignore[arg-type]
                placed_at=start + timedelta(minutes=i),
                synthetic=True,
            )
        )
    model = train(rows, "test-model")
    m = model.info["metrics"]
    assert m["model"]["rocAuc"] > 0.7
    assert model.info["data"]["source"] == "synthetic (simulator)"
    assert model.info["coefficients"]["phone_suspicious"] > 0
    assert m["testRows"] == 300


def test_train_refuses_too_little_data() -> None:
    pytest.importorskip("sklearn")
    from ordershield_risk.train import Row, train

    rows = [
        Row(
            features=_features(),
            rules_score=10.0,
            rto=False,  # type: ignore[arg-type]
            placed_at=datetime(2026, 12, 1, tzinfo=UTC),
            synthetic=True,
        )
        for _ in range(50)
    ]
    with pytest.raises(ValueError, match="Not enough"):
        train(rows, "x")
