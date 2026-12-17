"""Trains the RTO model from stored assessments and delivery outcomes.

    python -m ordershield_risk.train --out models/rto-model.json

Reads every order that has a DELIVERED or RTO outcome together with the features of its latest
risk assessment, splits by time (the newest orders are the test set, as they would be in
production), fits a standardised logistic regression and evaluates it against the rules score on
the same held-out orders. Every metric printed or saved comes from this run's data.
"""

import argparse
import json
import os
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, roc_auc_score

from ordershield_risk.model import FEATURE_NAMES, Features, RtoModel, feature_vector

MIN_CLASS_ROWS = 20

QUERY = """
SELECT DISTINCT ON (o.id)
  ra.features, ra.score, oc.status, o."placedAt", o."externalId"
FROM orders o
JOIN outcomes oc ON oc."orderId" = o.id AND oc."brandId" = o."brandId"
JOIN risk_assessments ra ON ra."orderId" = o.id AND ra."brandId" = o."brandId"
JOIN brands b ON b.id = o."brandId"
WHERE oc.status IN ('DELIVERED', 'RTO')
  AND (%(brand)s::text IS NULL OR b.slug = %(brand)s::text)
ORDER BY o.id, ra."createdAt" DESC
"""


@dataclass(frozen=True)
class Row:
    features: Features
    rules_score: float
    rto: bool
    placed_at: datetime
    synthetic: bool


def load_rows(database_url: str, brand_slug: str | None = None) -> list[Row]:
    import psycopg  # training-only dependency

    rows: list[Row] = []
    with psycopg.connect(database_url) as conn, conn.cursor() as cur:
        cur.execute(QUERY, {"brand": brand_slug})
        for features, score, status, placed_at, external_id in cur.fetchall():
            f: Features = features or {}
            rules = f.get("rules_score", score)
            rows.append(
                Row(
                    features=f,
                    rules_score=float(rules) if isinstance(rules, int | float) else float(score),
                    rto=status == "RTO",
                    placed_at=placed_at,
                    synthetic=str(external_id).startswith("SIM-"),
                )
            )
    return rows


def _capture_at(scores: np.ndarray, y: np.ndarray, budget: float) -> float:
    """Share of all RTOs found in the riskiest `budget` share of orders (a review budget)."""
    k = max(1, round(len(scores) * budget))
    top = np.argsort(-scores, kind="stable")[:k]
    return float(y[top].sum() / max(1, y.sum()))


def _calibration(p: np.ndarray, y: np.ndarray, bins: int = 5) -> list[dict[str, float]]:
    order = np.argsort(p, kind="stable")
    out = []
    for chunk in np.array_split(order, bins):
        if len(chunk):
            out.append(
                {
                    "predicted": round(float(p[chunk].mean()), 4),
                    "observed": round(float(y[chunk].mean()), 4),
                    "n": len(chunk),
                }
            )
    return out


def train(rows: list[Row], version: str, test_share: float = 0.25) -> RtoModel:
    rows = sorted(rows, key=lambda r: r.placed_at)
    y_all = np.array([1 if r.rto else 0 for r in rows])
    positives, negatives = int(y_all.sum()), int(len(y_all) - y_all.sum())
    if min(positives, negatives) < MIN_CLASS_ROWS * 2:
        raise ValueError(
            f"Not enough labelled orders: {positives} RTO and {negatives} delivered; "
            f"need at least {MIN_CLASS_ROWS * 2} of each."
        )
    cut = int(len(rows) * (1 - test_share))
    train_rows, test_rows = rows[:cut], rows[cut:]
    x_train = np.array([feature_vector(r.features) for r in train_rows])
    x_test = np.array([feature_vector(r.features) for r in test_rows])
    y_train, y_test = y_all[:cut], y_all[cut:]
    if y_test.sum() == 0 or y_test.sum() == len(y_test):
        raise ValueError("The test period has only one outcome class; add more data.")

    mean = x_train.mean(axis=0)
    scale = x_train.std(axis=0)
    scale[scale == 0] = 1.0
    clf = LogisticRegression(max_iter=2000)
    clf.fit((x_train - mean) / scale, y_train)

    p_test = clf.predict_proba((x_test - mean) / scale)[:, 1]
    rules_test = np.array([r.rules_score for r in test_rows])
    metrics = {
        "testRows": len(test_rows),
        "testRtoRate": round(float(y_test.mean()), 4),
        "model": {
            "rocAuc": round(float(roc_auc_score(y_test, p_test)), 4),
            "prAuc": round(float(average_precision_score(y_test, p_test)), 4),
            "brier": round(float(brier_score_loss(y_test, p_test)), 4),
            "logLoss": round(float(log_loss(y_test, p_test)), 4),
            "rtoCapturedAtTop20pct": round(_capture_at(p_test, y_test, 0.2), 4),
            "calibration": _calibration(p_test, y_test),
        },
        "rules": {
            "rocAuc": round(float(roc_auc_score(y_test, rules_test)), 4),
            "prAuc": round(float(average_precision_score(y_test, rules_test)), 4),
            "rtoCapturedAtTop20pct": round(_capture_at(rules_test, y_test, 0.2), 4),
        },
    }
    synthetic = sum(r.synthetic for r in rows)
    info: dict[str, Any] = {
        "trainedAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "data": {
            "rows": len(rows),
            "trainRows": len(train_rows),
            "rtoRate": round(positives / len(rows), 4),
            "split": "by order time; newest share held out for testing",
            "from": rows[0].placed_at.isoformat(),
            "to": rows[-1].placed_at.isoformat(),
            "source": "synthetic (simulator)"
            if synthetic == len(rows)
            else f"{synthetic} synthetic of {len(rows)} orders",
        },
        "metrics": metrics,
        "coefficients": {
            name: round(float(c), 4) for name, c in zip(FEATURE_NAMES, clf.coef_[0], strict=True)
        },
    }
    return RtoModel(
        version=version,
        feature_names=FEATURE_NAMES,
        mean=tuple(float(v) for v in mean),
        scale=tuple(float(v) for v in scale),
        coef=tuple(float(v) for v in clf.coef_[0]),
        intercept=float(clf.intercept_[0]),
        info=info,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0] if __doc__ else None)
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    parser.add_argument("--out", default="models/rto-model.json")
    parser.add_argument("--version", default=f"rto-lr-{datetime.now(UTC).strftime('%Y%m%d-%H%M')}")
    parser.add_argument("--test-share", type=float, default=0.25)
    parser.add_argument("--brand", help="only this brand's orders (brand slug); default: all")
    args = parser.parse_args(argv)
    if not args.database_url:
        print("Set DATABASE_URL or pass --database-url", file=sys.stderr)
        return 2

    rows = load_rows(args.database_url, args.brand)
    try:
        model = train(rows, args.version, args.test_share)
    except ValueError as error:
        print(str(error), file=sys.stderr)
        return 1
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(model.to_json(), indent=2) + "\n", encoding="utf-8")

    m = model.info["metrics"]
    print(f"Model {model.version} written to {out}")
    print(f"Data: {json.dumps(model.info['data'])}")
    print(f"Held-out orders: {m['testRows']} (RTO rate {m['testRtoRate']:.1%})")
    for name in ("model", "rules"):
        s = m[name]
        print(
            f"  {name:5}  ROC AUC {s['rocAuc']:.3f}  PR AUC {s['prAuc']:.3f}  "
            f"RTO caught in riskiest 20%: {s['rtoCapturedAtTop20pct']:.1%}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
