# Track 2 Challenge: The Cost of Noise — Smarter Signals, Lower Bills

## Context
A fast-growing fintech platform (`payment-gateway`, `ledger-service`, `fraud-check`) is already instrumented with OpenTelemetry and Prometheus and wired through **Grafana Alloy** to **Prometheus**, **Loki**, **Tempo**, and **Grafana**.

Your observability bills are skyrocketing and engineers are drowning in noise:
- **High-cardinality metrics:** Prometheus active series explode because unbounded `user_id`, `tx_id`, `request_id`, and `instance_ip` labels are exported untouched.
- **Verbose log flood & PII leaks:** Services emit constant `DEBUG` heartbeats, `/health` noise, and raw customer emails / card last-4 fields into Loki.
- **100% unfiltered trace ingestion:** Every `/health` probe and routine low-value payment sends full span trees into Tempo.
- **Alert fatigue:** Duplicate and overly sensitive Grafana alerts constantly fire on harmless noise, burying real fintech failures (`503` outages, slow settlement, fraud timeouts, and HTTP `200` silent settlement mismatches).

AI coding tools are allowed, so we expect **real measured ingestion savings** in Grafana Alloy without blinding yourself to production failures.

## Mandatory Deliverables (3 to 4 Hours Target)

1. **Cardinality & Metric Bill Optimization (Grafana Alloy + Prometheus):**
   - Inspect `prometheus_tsdb_head_series` and label cardinality on `fintech_http_requests_total` / `fintech_payment_volume_inr_total`.
   - Use `Grafana Alloy` (`prometheus.relabel` / `otelcol` transforms) and/or source metrics cleanup to drop unbounded labels (`user_id`, `tx_id`, `request_id`, `instance_ip`) while preserving accurate business & RED metrics (`service`, `endpoint`, `status`, `corridor`, `merchant_tier`).
   - Show measured **Before vs. After** active series and sample ingestion rates.

2. **Log Noise Filtering & PII Masking (Grafana Alloy + Loki):**
   - Configure `loki.process` stages in `telemetry/alloy/config.alloy` (e.g., `stage.drop`, `stage.replace`) to filter repetitive `DEBUG` heartbeats and `/health` probe logs, and redact customer emails / card metadata before storage.
   - Keep `WARN`/`ERROR` and `SILENT_SETTLEMENT_MISMATCH` audit logs 100% searchable with `trace_id` correlation. Measure **Before vs. After** Loki ingested bytes (`bytes_over_time`).

3. **Metric-First Pipeline & Tail-Based Trace Sampling (Grafana Alloy + Tempo):**
   - Derive RED metrics before sampling (`otelcol.connector.spanmetrics` with exemplars) so latency and error rates stay exact even when healthy traces are sampled down.
   - Drop `/health` spans and configure `otelcol.processor.tail_sampling` so routine `200` payments sample down cleanly (e.g., `5%–10%`) while **100% of error (`5xx`), slow (`>800ms`), high-value `INR`, and `silent_mismatch` traces are retained**. Show **Before vs. After** spans/sec savings.

4. **Alert Noise Cleanup & Incident-Safe Alerting (Grafana Unified Alerting):**
   - Audit `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`, silence/remove the duplicate and noisy flapping rules, and configure symptom-based actionable alerts (such as high-value payment `5xx` burn, p95 latency degradation, and HTTP `200` `fintech_silent_settlement_mismatch_total` detection).

5. **Grafana MCP (`mcp-grafana`) + Live Cost-Cut Verification (Fault Replay):**
   - Configure the official Grafana MCP server (`mcp-grafana`) against your local Grafana stack (`http://localhost:3000`).
   - At the judging table, we will trigger a **live fintech fault** on your already-optimized stack (`POST /admin/fault`). You must prove that your alerts still fire, query live metrics/logs/traces via Grafana + `mcp-grafana`, and diagnose the incident with zero blind spots.

> **Rule:** Cutting telemetry by blindly dropping errors or turning off pipelines without proving Before vs. After savings AND passing the live fault replay test via Grafana + `mcp-grafana` will not qualify.
