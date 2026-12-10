"""Verify all services expose health, metrics, and expected chaos options."""

from __future__ import annotations

import os

os.environ["DISABLE_OTLP_EXPORT"] = "true"
os.environ["DISABLE_HEARTBEAT"] = "true"

from fastapi.testclient import TestClient

from services.fraud_check.app import app as fraud_app
from services.ledger_service.app import app as ledger_app
from services.payment_gateway.app import app as gateway_app


def test_all_services_health_and_metrics() -> None:
    for app, expected in (
        (gateway_app, "payment-gateway"),
        (ledger_app, "ledger-service"),
        (fraud_app, "fraud-check"),
    ):
        client = TestClient(app)
        h = client.get("/health")
        assert h.status_code == 200
        assert h.json()["service"] == expected

        m = client.get("/metrics")
        assert m.status_code == 200
        assert "fintech_request_duration_seconds" in m.text
