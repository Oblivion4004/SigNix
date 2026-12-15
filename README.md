# Cost of Noise — Track 2 Starter Kit (Observability Hackathon 2026)

An intentionally over-instrumented **Fintech Payment & Ledger** microservices stack wired through **Grafana Alloy** to **Prometheus**, **Loki**, **Tempo**, and **Grafana**.

Read [`PROBLEM_STATEMENT.md`](PROBLEM_STATEMENT.md) carefully before editing code or Alloy configs.

---

## Architecture

- **`frontend`** (`:8080`) — Fintech Merchant Checkout & Settlement Simulator UI (same-origin `/api/pay` + live service health strip + copyable `tx_id` log).
- **`payment-gateway`** (`:8011`) — Authorizes `INR` transactions, calls Fraud Check + Ledger, exposes `/metrics` and `/admin/fault`.
- **`ledger-service`** (`:8012`) — Commits double-entry settlement records and detects charge-vs-settled divergence.
- **`fraud-check`** (`:8013`) — Evaluates transaction risk scores with nested spans and verbose `DEBUG` logs.
- **`traffic-gen`** — Drives continuous fintech requests, high-cardinality `user_id` / `tx_id` labels, and constant `/health` probes.
- **`alloy`** (`:4317`, `:4318`, `:12345`) — Grafana Alloy OTLP + Prometheus scrape + Loki pipeline (`telemetry/alloy/config.alloy`).
- **`prometheus`** (`:9090`), **`loki`** (`:3100`), **`tempo`** (`:3200`), **`grafana`** (`:3000`, `admin` / `admin`).

---

## Quick Start

```bash
cp .env.example .env
docker compose up --build -d
```

*(If Docker BuildKit hits a corporate/local TLS proxy during build, run `DOCKER_BUILDKIT=0 docker compose build && docker compose up -d`.)*

Check running UIs & endpoints:
- **Fintech Checkout UI:** http://localhost:8080 (triggers live transactions + displays settlement status & `tx_id`)
- **Grafana:** http://localhost:3000 (`admin` / `admin`) — inspect **Alerting** (`Fintech-Noise`) and **Explore**
- **Grafana Alloy UI:** http://localhost:12345 (`POST http://localhost:12345/-/reload` hot-reloads `telemetry/alloy/config.alloy`)
- **Prometheus:** http://localhost:9090

---

## Useful Baseline & Verification Commands

### Measure Telemetry Baseline (Before vs. After)
```bash
# Active time series in Prometheus
curl -s 'http://localhost:9090/api/v1/query?query=prometheus_tsdb_head_series'

# Loki log ingestion bytes/sec (last 1m) and lines/sec
curl -s -G 'http://localhost:3100/loki/api/v1/query' --data-urlencode 'query=sum(bytes_rate({service_name=~".+"}[1m]))'
curl -s -G 'http://localhost:3100/loki/api/v1/query' --data-urlencode 'query=sum(rate({service_name=~".+"}[1m]))'

# Grafana Alloy pipeline & hot reload after editing telemetry/alloy/config.alloy
curl -X POST http://localhost:12345/-/reload
```

### Verify Grafana MCP (`mcp-grafana`)
Connect `mcp-grafana` to `http://localhost:3000` (`GRAFANA_USERNAME=admin`, `GRAFANA_PASSWORD=admin`) so your AI assistant can inspect live Prometheus, Loki, Tempo, and alert states during judging.

### Replay Production Faults (Verify No Blind Spots After Cost Cuts)
```bash
docker compose exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15
```

### Run Unit Tests
```bash
docker compose exec payment-gateway pytest -q
# Or locally in a Python 3.12+ virtualenv with services/requirements.txt installed:
pytest -q
```

---

## Ground Rules for Participants
- Fork or work in your team's repository; **do not open pull requests back to `grafanamumbai/cost-of-noise`**.
- Keep changes bounded for laptop portability and be ready to demonstrate **Before vs. After** telemetry metrics, zero blind spots during `--replay-faults`, and live `mcp-grafana` diagnostics at the judging table.
