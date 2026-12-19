"""Unit tests for payment flow, chaos toggles, and bounded instrumentation."""

from __future__ import annotations

import os

os.environ["DISABLE_OTLP_EXPORT"] = "true"
os.environ["DISABLE_HEARTBEAT"] = "true"

from fastapi.testclient import TestClient
from prometheus_client.parser import text_string_to_metric_families

from services.fraud_check.app import app as fraud_app
from services.ledger_service.app import app as ledger_app
from services.payment_gateway import app as pg_module


class _MockAsyncClient:
    """Routes payment-gateway httpx calls in-process to fraud-check and ledger-service."""

    def __init__(self, *args, **kwargs) -> None:
        self._fraud = TestClient(fraud_app)
        self._ledger = TestClient(ledger_app)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, url: str, json: dict, **kwargs):
        if "/fraud/score" in url:
            return self._fraud.post("/fraud/score", json=json)
        if "/ledger/record" in url:
            return self._ledger.post("/ledger/record", json=json)
        raise AssertionError(f"Unexpected URL: {url}")


def _metric(client: TestClient, name: str, **labels: str) -> float:
    samples = text_string_to_metric_families(client.get("/metrics").text)
    return sum(
        sample.value
        for family in samples
        for sample in family.samples
        if sample.name == name and sample.labels == labels
    )


def test_happy_payment_and_bounded_metrics(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    client = TestClient(pg_module.app)

    client.post("/admin/fault", json={"mode": "normal"})
    requests = {"service": "payment-gateway", "endpoint": "/pay", "status_code": "200"}
    volume = {
        "service": "payment-gateway", "status": "ok", "merchant_tier": "retail", "corridor": "upi_collect"
    }
    start_requests = _metric(client, "fintech_http_requests_total", **requests)
    start_volume = _metric(client, "fintech_payment_volume_inr_total", **volume)
    for user_id, amount in (("usr_99991", 1250.0), ("usr_99992", 750.0)):
        response = client.post(
            "/pay",
            json={"user_id": user_id, "amount_inr": amount, "corridor": "upi_collect", "merchant_tier": "retail"},
        )
        assert response.status_code == 200
        assert response.json()["charged_inr"] == amount
        assert response.json()["settled_inr"] == amount

    assert _metric(client, "fintech_http_requests_total", **requests) - start_requests == 2
    assert _metric(client, "fintech_payment_volume_inr_total", **volume) - start_volume == 2000.0
    metrics_text = client.get("/metrics").text
    for key in ("user_id", "tx_id", "request_id", "instance_ip"):
        assert f'{key}="' not in metrics_text


def test_open_payment_inputs_do_not_become_metric_labels(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    client = TestClient(pg_module.app)
    client.post("/admin/fault", json={"mode": "normal"})
    volume = {
        "service": "payment-gateway", "status": "ok", "merchant_tier": "other", "corridor": "other"
    }
    start_volume = _metric(client, "fintech_payment_volume_inr_total", **volume)

    response = client.post(
        "/pay",
        json={"user_id": "usr_123", "amount_inr": 41.25, "corridor": "private-route", "merchant_tier": "custom-tier"},
    )
    assert response.status_code == 200
    assert response.json()["corridor"] == "private-route"
    assert _metric(client, "fintech_payment_volume_inr_total", **volume) - start_volume == 41.25
    metrics_text = client.get("/metrics").text
    assert "private-route" not in metrics_text
    assert "custom-tier" not in metrics_text


def test_silent_mismatch_fault_mode(monkeypatch) -> None:
    monkeypatch.setattr(pg_module.httpx, "AsyncClient", _MockAsyncClient)
    labels = {"service": "payment-gateway", "corridor": "card_3ds"}
    mismatch = "fintech_silent_settlement_mismatch_total"
    committed = "fintech_committed_volume_inr_total"
    with TestClient(pg_module.app) as client:
        assert 'fintech_silent_settlement_mismatch_total{corridor="card_3ds",service="payment-gateway"} 0.0' in client.get("/metrics").text
        before_charged = _metric(client, committed, **labels, stage="charged")
        ledger_labels = {"service": "ledger-service", "corridor": "card_3ds", "stage": "settled"}
        before_settled = _metric(client, committed, **ledger_labels)
        assert client.post("/admin/fault", json={"mode": "silent_mismatch"}).status_code == 200
        try:
            resp = client.post("/pay", json={"user_id": "usr_88881", "amount_inr": 5000.0, "corridor": "card_3ds"})
            assert resp.status_code == 200
            assert resp.json()["charged_inr"] == 5000.0
            assert resp.json()["settled_inr"] == 500.0
            assert _metric(client, mismatch, **labels) == 1.0
            assert _metric(client, committed, **labels, stage="charged") - before_charged == 5000.0
            assert _metric(client, committed, **ledger_labels) - before_settled == 500.0
        finally:
            client.post("/admin/fault", json={"mode": "normal"})


def test_ledger_flags_a_single_paise_difference() -> None:
    response = TestClient(ledger_app).post("/ledger/record", json={
        "tx_id": "synthetic", "user_id": "synthetic", "charged_inr": 101.23, "settled_inr": 101.22,
    })
    assert response.status_code == 200
    assert response.json()["mismatch"] is True


def test_invalid_fault_mode_rejected() -> None:
    client = TestClient(pg_module.app)
    resp = client.post("/admin/fault", json={"mode": "nonexistent"})
    assert resp.status_code == 400
