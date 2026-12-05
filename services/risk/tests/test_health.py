from datetime import datetime

from fastapi.testclient import TestClient

from ordershield_risk.health import build_health
from ordershield_risk.main import app

client = TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "risk"
    assert body["checks"] == {}
    datetime.fromisoformat(body["timestamp"])  # valid ISO-8601


def test_build_health_degraded_when_dependency_down() -> None:
    assert build_health({"model": "down"}).status == "degraded"
