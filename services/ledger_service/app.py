"""Ledger microservice (port 8012) storing double-entry settlement records."""

from __future__ import annotations

import os
import time
from collections import deque
from contextlib import asynccontextmanager

from fastapi import FastAPI
from opentelemetry import trace
from pydantic import BaseModel

from services.common.telemetry import (
    FINTECH_COMMITTED_VOLUME_INR,
    METRIC_CORRIDORS,
    metric_corridor,
    record_request_metrics,
    setup_telemetry,
    start_debug_heartbeat,
)

SERVICE_NAME = "ledger-service"
tracer = trace.get_tracer(SERVICE_NAME)
recent_entries: deque[dict[str, object]] = deque(maxlen=500)


class LedgerRecord(BaseModel):
    tx_id: str
    user_id: str
    charged_inr: float
    settled_inr: float
    corridor: str = "upi_collect"


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_debug_heartbeat(log, SERVICE_NAME, interval_s=float(os.getenv("HEARTBEAT_INTERVAL_S", "2.0")))
    for corridor in METRIC_CORRIDORS:
        FINTECH_COMMITTED_VOLUME_INR.labels(service=SERVICE_NAME, stage="settled", corridor=corridor)
    yield


app = FastAPI(title="Fintech Ledger Service", version="1.0.0", lifespan=lifespan)
log = setup_telemetry(app, SERVICE_NAME)


@app.get("/health")
def health() -> dict[str, object]:
    log.debug("health_probe status=ok entries=%d service=%s", len(recent_entries), SERVICE_NAME)
    return {"status": "ok", "service": SERVICE_NAME, "entries": len(recent_entries)}


@app.post("/ledger/record")
def record_entry(entry: LedgerRecord) -> dict[str, object]:
    t0 = time.perf_counter()
    mismatch = round(entry.charged_inr * 100) != round(entry.settled_inr * 100)

    with tracer.start_as_current_span("ledger.commit") as span:
        span.set_attribute("fintech.tx_id", entry.tx_id)
        span.set_attribute("fintech.ledger_mismatch", mismatch)
        span.set_attribute("fintech.corridor", entry.corridor)

        log.debug(
            "ledger_precheck tx_id=%s user_id=%s double_entry=pending",
            entry.tx_id,
            entry.user_id,
        )
        recent_entries.append(
            {
                "tx_id": entry.tx_id,
                "charged_inr": entry.charged_inr,
                "settled_inr": entry.settled_inr,
                "mismatch": mismatch,
            }
        )
        FINTECH_COMMITTED_VOLUME_INR.labels(
            service=SERVICE_NAME, stage="settled", corridor=metric_corridor(entry.corridor)
        ).inc(entry.settled_inr)
        if mismatch:
            log.warning(
                "ledger_amount_divergence tx_id=%s charged_inr=%.2f settled_inr=%.2f",
                entry.tx_id,
                entry.charged_inr,
                entry.settled_inr,
            )
        else:
            log.info("ledger_committed tx_id=%s settled_inr=%.2f", entry.tx_id, entry.settled_inr)

    record_request_metrics(
        service=SERVICE_NAME,
        endpoint="/ledger/record",
        status_code=200,
        duration_s=time.perf_counter() - t0,
    )
    return {"recorded": True, "tx_id": entry.tx_id, "mismatch": mismatch}
