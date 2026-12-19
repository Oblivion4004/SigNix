# SigNix Track 2 judging evidence

The profile B audit below captures the original observability blind spots. The optimized profile D fixes the first mismatch counter, starts evidence traces at the gateway, samples traces after deriving RED, and replaces legacy alerts with four symptom rules. The [requirements matrix](../REQUIREMENTS_TRACEABILITY.md) records the latest checked results. [Matched D capture](../runs/D-20261219T100522Z-334c1a/report.json) · [Official replay and live MCP](../runs/D-20261219T100522Z-334c1a/optimized-replay.json)

SigNix reduced observability volume in the original KuberPay stack while preserving application behavior. In the first verified candidate, profile B, the same 120 seeded payments and health probes produced 39.1% fewer Prometheus head series, 26.2% fewer samples per second, and 43.7% fewer Loki log bytes. Profile B is the measured metrics-and-logs improvement. The combined optimization and official live replay are still pending.

## Before and after on the same workload

| Signal | Starter A | Candidate B | What changed |
| --- | ---: | ---: | --- |
| Prometheus head series | 2,435 | 1,483 | 39.1% fewer |
| Prometheus samples/sec | 148.06 | 109.24 | 26.2% fewer |
| HTTP counter series | 360 | 3 | 360 request observations in each run |
| Attempted INR counter series | 120 | 12 | ₹211,861.87 in each run |
| Loki log bytes | 985,620 | 555,214 | 43.7% fewer |
| Loki log lines matching the raw synthetic PII canary | 120 | 0 | B retained 120 masked payment diagnostics |
| Tempo spans/sec | 21.15 | 21.13 | Both profiles retained full traces |

A used starter commit `33f78ae`, B used the same starter with the local telemetry changes, and both used seed `202619`, one payment per second and three health probes per tick. Prometheus samples/sec and Tempo spans/sec include the drain interval. The figures measure telemetry volume. [Starter A report](../runs/A-20261219T091430Z-72b05b/report.json) · [Candidate B report](../runs/B-20261219T092539Z-9098c4/report.json) · [Grafana comparison](http://127.0.0.1:3001/d/signix-telemetry-volume)

## Root causes and what we changed

| Finding | Root cause | Current result |
| --- | --- | --- |
| Prometheus created new series per request. | HTTP counters included `user_id`, `tx_id`, `request_id` and `instance_ip`. Attempted INR included unique IDs and unbounded merchant tiers. The Alloy scrape forwarded the labels as-is. | Aggregate at instrumentation time. HTTP uses service, endpoint and status code. Attempted INR uses status, service, corridor and merchant tier, with an `other` bucket for unknown business labels. Correlation IDs remain available in diagnostic logs and traces. [Instrumentation](../services/common/telemetry.py) |
| Loki stored repetitive DEBUG records and synthetic cleartext customer data. | Health probes, heartbeats and serialization diagnostics were forwarded without filtering. The payment debug message included the email and card last four. | Removed those values from the application log message and added Alloy filtering and masking before Loki. Verified a synthetic WARN was retained and masked with its trace ID while the DEBUG control was dropped. [Alloy](../telemetry/alloy/config.alloy) · [Canary results](../runs/B-20261219T092539Z-9098c4/alloy-canary.json) |
| Tempo stored full traces for health probes and routine payments. | Alloy batches and exports the entire trace stream. | B provides the retained-trace control. Health-span filtering, spanmetrics RED with clickable exemplars, and tail sampling remain to be implemented and measured. [Alloy](../telemetry/alloy/config.alloy) |
| Unified Alerting showed duplicate warnings and alerts on routine activity. | The starter evaluated global p95 above 20 ms and p90 above 15 ms, alerted on any traffic, and alerted above 200 head series. All four rules had a zero-second hold. | B still loads these rules. The low, fixed head-series threshold fired even after reducing cardinality to 1,483. Replace nuisance rules with actionable symptoms and verify the firing, delivery, recovery and healthy-control behavior. [Starter rules](../telemetry/grafana/provisioning/alerting/noisy-alerts.yaml) |
| Mismatch chart showed zero while Loki showed actual HTTP 200 settlement failures. | Per-corridor mismatch counters only appeared when incremented. Their first scraped values were already 2, 2, 5 and 1. The chart’s five-minute `increase()` had no zero baseline and returned zero for all four. | Reproduced against the live candidate. Initialize the bounded corridor counters at zero before the first scrape, then verify that a first mismatch appears in the chart and triggers a dedicated alert. [Runtime audit](../runs/judging-review-20261219/runtime-audit.json) · [Prometheus instrumentation guidance](https://prometheus.io/docs/practices/instrumentation/#avoid-missing-metrics) |
| Tempo search displayed `root span not yet received`. | The baseline and candidate capture script injected a synthetic `traceparent` whose parent span was never exported. Tempo returned the app spans by trace ID, including the gateway-to-fraud and gateway-to-ledger edges. | The four rechecked traces each have one missing upstream parent at `POST /pay`. Export a real generator client span or let the gateway start the trace for evidence runs. Recheck the full waterfall before judging. [Capture driver](../scripts/capture_baseline.py) · [Runtime audit](../runs/judging-review-20261219/runtime-audit.json) · [Tempo root-span explanation](https://github.com/grafana/tempo/issues/4693) |

## Incident diagnosis from the attached screenshots

**1. Detection.** The selected 30-minute UTC range showed 3.98% gateway HTTP 5xx, 1.79 s payment p95, 0.09 payments/sec and 0.38% average CPU for the busiest service, measured against one core. The latency and error colors come from Grafana panel thresholds. Screenshot values summarize the selected range.

![SigNix incident KPI cards](../runs/judging-review-20261219/screenshots/01-incident-kpis.png)

**2. Localization.** Around 09:30 UTC, gateway and fraud 5xx rose together and the short-window p95 approached 2.5 s. The CPU trend stayed under about 2% of a core, so the charts give little support to CPU saturation as the cause. The stored replay windows and correlated spans establish which fault was active.

![HTTP 5xx, p95 latency, payment request rate, and CPU trends](../runs/judging-review-20261219/screenshots/02-incident-trends.png)

**3. Root cause and business impact.** At 09:31:13 UTC, the gateway audit recorded an HTTP 200 that charged ₹17,963.04 and settled ₹1,796.30. The settling amount was deliberately set to one tenth by the simulator. Use the same trace ID to join gateway, fraud and ledger logs and open the 17 stored app spans in Tempo. This explains why an HTTP-error-only rule misses the incident. The screenshot also shows the mismatch-chart blind spot and the continuously firing legacy head-series alert. [Runtime audit](../runs/judging-review-20261219/runtime-audit.json) · [Grafana incident window](http://127.0.0.1:3001/d/signix-incident-evidence?from=1797672280000&to=1797672820000&timezone=utc)

![Legacy alert noise, settlement mismatch logs and Tempo results](../runs/judging-review-20261219/screenshots/03-alerts-logs-traces.png)

The organizer’s fault code remains functional. The diagnosis for each scenario follows the actual payment or dependency symptom.

| Injected fault | Observed root cause and evidence | Profile B cases with correlated logs and a stored trace |
| --- | --- | ---: |
| Gateway 503 | Simulated acquiring-bank rejection in the gateway. The payment returns 503 before the ledger call. | 5/5 |
| Slow settlement | The gateway inserts a wait before posting to the ledger. Requests remain HTTP 200 and take longer than 800 ms. | 10/10 |
| Fraud timeout | The fraud handler returns 504 after its simulated timeout. The gateway translates that dependency response to 502. | 6/6 |
| Silent mismatch | The gateway submits one tenth of the charged amount to the ledger in the fault mode. The ledger records the divergence and the payment still returns 200. | 10/10 |

These counts cover observed symptoms in the controlled B exercise. Each mode was reset and followed by a successful recovery payment. [Candidate B fault observations](../runs/B-20261219T092539Z-9098c4/report.json) · [Critical correlation results](../runs/B-20261219T092539Z-9098c4/critical-evidence.json)

## Validations to show the judges

| Scoring category | Evidence we can demonstrate now | Evidence still needed for full acceptance |
| --- | --- | --- |
| **Instrumentation & Signal Collection · 20** | Five in-container tests passed. Positive controls verified WARN retention, email and card masking, DEBUG removal and intact trace IDs. | Repeat the full log corpus and health-span hygiene checks on combined profile D. Audit future spanmetrics dimensions and verify that protected telemetry survives. |
| **Distributed Tracing / Correlation · 20** | All 31 observed critical cases in B had correlated logs and a stored trace. The pictured HTTP 200 case has gateway, fraud and ledger client/server links. | Correct the capture driver’s root span and exercise the Loki-to-Tempo click in Grafana. Show 5–10% routine-success retention and verify every observed 5xx, slow, high-value INR and mismatch trace in the test corpus. |
| **Metrics, Cardinality & Cost / Business SLIs · 20** | Matched A/B reductions. A separate live reconciliation matched 164 gateway requests, 11 HTTP 5xx, 164 latency observations and 81,347,492 attempted paise. | Prove charged and settled amounts independently, fix the first mismatch counter delta, and verify span-derived RED, clickable exemplars and Tempo volume savings. |
| **Reliability, SLOs & Alerting · 20** | Captured the original noisy rule inventory, client symptoms for all four faults and a successful payment after each reset. | Replace the legacy rules, prove dedicated detection of hard failures and HTTP 200 mismatch, and record real firing and resolved deliveries with timing. |
| **Grafana Dashboards & Live Demo with MCP · 20** | Two provisioned dashboards queried live data, and official MCP read-only queries reached Prometheus, Loki, Tempo and Grafana alert state on B. | Run the official replay command on the combined optimized stack and execute a live investigation using the same incident window across Grafana and MCP. |

[Docker test output](../runs/judging-review-20261219/pytest.txt) · [Live metric reconciliation](../runs/B-20261219T092539Z-9098c4/metrics-proof.json) · [Dashboard checks](../runs/dashboards-20261219T094829Z/grafana-layout.json) · [Official MCP smoke results](../runs/B-20261219T092539Z-9098c4/mcp-smoke.json) · [Requirements traceability](../REQUIREMENTS_TRACEABILITY.md)

## Setup and measurement issues encountered

- Docker Desktop initially reported that Windows Virtual Machine Platform was disabled. The running Linux Compose stack now serves the candidate. Compose Grafana uses port 3001 because the workstation already had a native Grafana on port 3000. [Baseline setup](baseline.md)
- The B collector received HTTP 401 on two starter alert snapshots. Grafana logged a login-attempt limit during the run. The later rule-state API and official MCP smoke succeeded. These observations leave two alert snapshots unavailable. [Candidate B report](../runs/B-20261219T092539Z-9098c4/report.json)
- The initial sample-rate KPI rendered float and native-histogram counters as two values. The dashboard now sums sample types, matching the baseline collector, and Grafana returned one value. The dashboard verifier also confirmed that an idle five-minute Loki window shows zero retained bytes per second. [Grafana panel definition](../candidate/grafana/dashboards/telemetry-volume.json) · [Dashboard comparison evidence](../runs/dashboards-20261219T094829Z/grafana-layout.json)
