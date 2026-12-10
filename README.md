# Cost of Noise — Track 2 Starter Kit (Observability Hackathon 2026)

An intentionally over-instrumented **Fintech Payment & Ledger** microservices stack wired through **Grafana Alloy** to **Prometheus**, **Loki**, **Tempo**, and **Grafana**.

Read [`PROBLEM_STATEMENT.md`](PROBLEM_STATEMENT.md) before making changes.

---

## Architecture

- **`payment-gateway`** (`:8011`) — Authorizes `INR` transactions, calls Fraud Check + Ledger, exposes `/metrics` and `/admin/fault`.
- **`ledger-service`** (`:8012`) — Commits double-entry settlement records and detects charge-vs-settled divergence.
- **`fraud-check`** (`:8013`) — Evaluates transaction risk scores with nested spans and verbose debug logs.
- **`traffic-gen`** — Drives continuous fintech requests, high-cardinality `user_id` / `tx_id` labels, and constant `/health` probes.
- **`alloy`** (`:4317`, `:4318`, `:12345`) — Grafana Alloy OTLP + Prometheus scrape + Loki pipeline (`telemetry/alloy/config.alloy`).
- **`prometheus`** (`:9090`), **`loki`** (`:3100`), **`tempo`** (`:3200`), **`grafana`** (`:3000`, `admin`/`admin`).

---

## Quick Start

```bash
cp .env.example .env
docker compose up --build
```

Check running UIs & endpoints:
- **Grafana:** http://localhost:3000 (`admin` / `admin`) — see **Alerting** and **Explore**
- **Grafana Alloy UI:** http://localhost:12345 (`POST http://localhost:12345/-/reload` hot-reloads `config.alloy`)
- **Prometheus:** http://localhost:9090

---

## Useful Baseline & Verification Commands

### Measure Telemetry Baseline (Before vs. After)
```bash
# Active time series in Prometheus
curl -s 'http://localhost:9090/api/v1/query?query=prometheus_tsdb_head_series'

# Loki log ingestion bytes/sec (last 5m)
curl -s -G 'http://localhost:3100/loki/api/v1/query' --data-urlencode 'query=sum(rate(loki_distributor_bytes_received_total[5m]))'

# Alloy pipeline & hot reload after editing telemetry/alloy/config.alloy
curl -X POST http://localhost:12345/-/reload
```

### Replay Production Faults (Verify No Blind Spots After Cost Cuts)
```bash
docker compose exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15
```

### Run Unit Tests
```bash
pytest
```
