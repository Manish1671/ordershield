"""Trained RTO model: a logistic regression served from a JSON file.

Training (``ordershield_risk.train``) uses scikit-learn; serving needs no ML libraries. The file
holds the feature list, standardisation and coefficients, so it is small, reviewable and safe to
load (no pickle).
"""

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

Features = dict[str, float | int | str | bool | None]

#: Model inputs, all derived from the features the rules scorer stores with each assessment.
FEATURE_NAMES: tuple[str, ...] = (
    "is_cod",
    "log_amount",
    "item_count",
    "address_quality",
    "address_issue_count",
    "pincode_mismatch",
    "log_prior_orders",
    "log_prior_delivered",
    "prior_rto",
    "prior_cancelled",
    "pincode_rto_rate",
    "pincode_known",
    "phone_suspicious",
    "name_suspicious",
    "has_email",
    "odd_hour",
)


def _num(features: Features, key: str) -> float:
    value = features.get(key)
    if isinstance(value, bool):
        return 1.0 if value else 0.0
    if isinstance(value, int | float):
        return float(value)
    return 0.0


def feature_vector(features: Features) -> list[float]:
    """Turns stored scoring features into the model's numeric inputs (order of FEATURE_NAMES)."""
    hour = features.get("placed_hour_ist")
    values = {
        "is_cod": _num(features, "is_cod"),
        "log_amount": math.log1p(max(0.0, _num(features, "amount_rupees"))),
        "item_count": min(10.0, _num(features, "item_count")),
        "address_quality": _num(features, "address_quality") / 100,
        "address_issue_count": _num(features, "address_issue_count"),
        "pincode_mismatch": _num(features, "pincode_mismatch"),
        "log_prior_orders": math.log1p(_num(features, "customer_prior_orders")),
        "log_prior_delivered": math.log1p(_num(features, "customer_prior_delivered")),
        "prior_rto": min(3.0, _num(features, "customer_prior_rto")),
        "prior_cancelled": min(3.0, _num(features, "customer_prior_cancelled")),
        "pincode_rto_rate": _num(features, "pincode_rto_rate_smoothed"),
        "pincode_known": 1.0 if _num(features, "pincode_outcomes") >= 5 else 0.0,
        "phone_suspicious": _num(features, "phone_suspicious"),
        "name_suspicious": _num(features, "name_suspicious"),
        "has_email": _num(features, "has_email"),
        "odd_hour": 1.0 if isinstance(hour, int) and 0 <= hour < 5 else 0.0,
    }
    return [values[name] for name in FEATURE_NAMES]


@dataclass(frozen=True)
class RtoModel:
    version: str
    feature_names: tuple[str, ...]
    mean: tuple[float, ...]
    scale: tuple[float, ...]
    coef: tuple[float, ...]
    intercept: float
    #: Metadata written by training (metrics, data summary); served as-is for transparency.
    info: dict[str, Any]

    def probability(self, features: Features) -> float:
        """Estimated probability that the order ends in RTO."""
        x = feature_vector(features)
        z = self.intercept + sum(
            c * (v - m) / s for c, v, m, s in zip(self.coef, x, self.mean, self.scale, strict=True)
        )
        return 1 / (1 + math.exp(-z))

    def to_json(self) -> dict[str, Any]:
        return {
            "kind": "logistic-regression",
            "version": self.version,
            "featureNames": list(self.feature_names),
            "mean": list(self.mean),
            "scale": list(self.scale),
            "coef": list(self.coef),
            "intercept": self.intercept,
            "info": self.info,
        }

    @classmethod
    def from_json(cls, data: dict[str, Any]) -> "RtoModel":
        if data.get("kind") != "logistic-regression":
            raise ValueError("Unsupported model kind")
        names = tuple(str(n) for n in data["featureNames"])
        if names != FEATURE_NAMES:
            raise ValueError("Model was trained on a different feature set")
        n = len(names)
        mean = tuple(float(v) for v in data["mean"])
        scale = tuple(float(v) for v in data["scale"])
        coef = tuple(float(v) for v in data["coef"])
        if not (len(mean) == len(scale) == len(coef) == n) or any(s <= 0 for s in scale):
            raise ValueError("Malformed model file")
        return cls(
            version=str(data["version"]),
            feature_names=names,
            mean=mean,
            scale=scale,
            coef=coef,
            intercept=float(data["intercept"]),
            info=dict(data.get("info") or {}),
        )

    @classmethod
    def load(cls, path: str | Path) -> "RtoModel":
        return cls.from_json(json.loads(Path(path).read_text(encoding="utf-8")))
