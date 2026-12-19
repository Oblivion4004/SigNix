# Track 2 live investigation guide

Use this guide with the [requirements traceability matrix](../REQUIREMENTS_TRACEABILITY.md) and [local endpoint map](../DEVELOPMENT_PLAN.md#local-endpoints). It covers the organizer’s supplementary judging scenarios using the original KuberPay stack. The queries below are starting points. Verify each against the running, pinned stack and save its actual results before using it as evidence.

The [judging evidence walkthrough](judging-evidence.md) records the measured A/B results, screenshots, observed root causes, and open acceptance gaps.

## Open the optimized dashboards

Use a separate profile D Compose project after capturing profile A. Stop any earlier test stack using the same loopback ports before starting D. The optimized overlay adds a local receiver for recording Grafana alert deliveries.

```powershell
$candidateCompose = @('-p', 'signix-d', '-f', 'docker-compose.yml', '-f', 'compose.baseline.yml', '-f', 'compose.dashboard.yml', '-f', 'compose.optimized.yml')
docker compose @candidateCompose config --quiet
docker compose @candidateCompose up --build -d
```

Open [Before and after](http://127.0.0.1:3001/d/signix-before-after) for the recorded fault exercises and [Verified recovery](http://127.0.0.1:3001/d/signix-stable) for the measured healthy window. Use [Telemetry volume](http://127.0.0.1:3001/d/signix-telemetry-volume) for matched ingestion savings and [Incident evidence](http://127.0.0.1:3001/d/signix-incident-evidence) for live alerts, metrics, logs and traces. To open a retained error trace, expand **Server errors by service** with **View** in its panel menu, hover the exemplar marker and select **Query with Tempo**. A Loki audit log also opens its matching Tempo trace through the **TraceID** field.

## Connect official Grafana MCP

Use the [official v2.10.0 binary](https://github.com/grafana/mcp-grafana/releases/tag/v2.10.0) and the [example client configuration](../candidate/grafana/mcp-client.example.json). Set the executable path if it is absent from the client’s PATH. For a host-side MCP process, point `GRAFANA_URL` at the candidate Grafana in the [endpoint map](../DEVELOPMENT_PLAN.md#local-endpoints). The example uses the workstation’s port 3001.

Create a Grafana Viewer service account in the candidate stack. Provide its token as `GRAFANA_SERVICE_ACCOUNT_TOKEN` through the MCP client’s secret settings or inherited environment. The example enables read-only dashboard, Prometheus, Loki, Tempo and alert investigation. Keep the client’s configured token out of the repository and evidence exports.

Confirm the client lists dashboard search, Prometheus query, Loki search and Tempo trace lookup. For actual alert state, use a read-only GET of `/api/prometheus/grafana/api/v1/rules` through the Grafana API MCP tool and check the instance during firing and after reset. An alert rule definition alone does not verify the state. Archive real responses from the running 11.4.0 candidate before marking MCP verification complete.

## Rehearse the official replay

Run against the optimized Compose project with its original `traffic-gen` service running. Keep this rehearsal outside the matched cost-measurement windows.

```powershell
docker compose @candidateCompose --profile starter-traffic up -d traffic-gen
docker compose @candidateCompose --profile starter-traffic exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15
```

The [optimized replay verifier](../scripts/verify_optimized_replay.py) runs the same replay, records the Grafana rule lifecycles, checks webhook deliveries, and correlates each observed symptom with its retained traces. It needs a captured profile D report and the path to the official MCP binary. It also runs a separate live mismatch investigation. Keep the original fault modes available for judging. [Starter replay instructions](../README.md)

## Investigation paths

| Judges may ask about | Start with this evidence | Locate the cause and demonstrate the improvement |
| --- | --- | --- |
| Excessive payment logs | Loki bytes and line counts by service. Examine repeated payment DEBUG messages, heartbeats and health probes. | Trace repeated messages to emitting code and the original Alloy pipeline. Show the exact filter or redaction stage that changed, before/after bytes, and an audit or error log with a working trace link. Use synthetic canaries and redact excerpts. |
| High-cardinality metrics | Active series, sample ingestion rate and distinct values for the four unbounded dimensions on the affected families. | Identify where the request or transaction ID enters the metric labels. Show source aggregation and bounded dimensions, then compare series and sample rates under matched traffic. Reconcile request, error and INR totals. |
| Inconsistent transactions | Find the mismatch counter increase and a real HTTP 200 with unequal charged and settled INR. | Join payment and ledger events by transaction or trace ID and inspect the retained ledger span and mismatch audit. Show how the telemetry and alert reveal divergence. Rerun the same fault to prove the inconsistency remains diagnosable. |
| Communication failures between services | Start at a gateway 5xx, then inspect the failing outbound operation in the trace and the corresponding client and downstream evidence. | Use available status and error attributes to distinguish a downstream HTTP error from an actual transport exception. The starter’s fraud 504 translated into gateway 502 is a dependency failure example. A simulated bank rejection does not establish an inter-service transport failure. |
| Fraud timeouts | Compare fraud HTTP 504 and gateway HTTP 502 in the same window. | Correlate the fraud error log with the gateway client span and fraud server span. Verify the fraud rule fires and that a healthy fraud request and normal state follow reset. |
| Slow settlement | Inspect payment p95 and a retained slow trace. | Locate the measured settlement wait and compare it with the ledger commit and fraud spans. Show that the symptom-based rule fires, diagnostic spans survive sampling, and settlement latency recovers after reset. |
| Duplicate and noisy alerts | Review starter rule definitions, matching symptom windows and notification timestamps. | Show which legacy rules overlapped or fired under healthy load. Compare after candidate provisioning is restarted. Report real notification counts under equivalent load alongside required incident firing and resolved delivery. |

## Query and link starter set

Pick the same UTC window across the dashboard, Explore and MCP. Scope each metric to the labels actually stored in the tested profile. Use the exact matched run window for savings and keep the five-minute expressions below for investigation.

```promql
prometheus_tsdb_head_series
sum(rate(prometheus_tsdb_head_samples_appended_total[5m]))
count(count by (tx_id) (fintech_http_requests_total{tx_id!=""})) or vector(0)
sum by (service, endpoint, status_code) (rate(fintech_http_requests_total{status_code=~"5.."}[5m]))
histogram_quantile(0.95, sum by (le) (rate(fintech_request_duration_seconds_bucket{service="payment-gateway",endpoint="/pay"}[5m])))
sum by (corridor) (increase(fintech_silent_settlement_mismatch_total[5m]))
```

Repeat the label inspection for `user_id`, `request_id` and `instance_ip` on relevant families, including payment volume. A zero distinct-label result needs a positive metric-presence control. A missing time series can also produce zero in that expression. [Prometheus query basics](https://prometheus.io/docs/prometheus/3.0/querying/basics/)

```logql
sum by (service_name) (bytes_over_time({service_name=~".+"}[5m]))
{service_name="payment-gateway"} |~ "heartbeat_ok|health_probe|request_headers_parsed"
{service_name="payment-gateway"} |= "SILENT_SETTLEMENT_MISMATCH"
{service_name="fraud-check"} |= "fraud_model_timeout"
{service_name=~".+"} |= "<observed_trace_id>"
```

Use the actual 32-character trace ID from the log record or Prometheus exemplar in the final selector. Follow the Loki derived field into Tempo or look up the trace by ID through MCP. Inspect the server and client span sequence expected for that fault. Match timestamps and operation names, then follow the Grafana alert rule or notification back to the same symptom window. Use a verified settlement-operation signal when separating the settlement wait from end-to-end payment latency. [Loki metric queries](https://grafana.com/docs/loki/latest/query/metric_queries/) · [Existing Grafana data source links](../telemetry/grafana/provisioning/datasources/datasources.yaml)

## Evidence to save

1. Record the triggering event, UTC window, dashboard or alert link, and observed symptom. Use fault mode only to locate the test window.
2. Through the official Grafana MCP server, save sanitized request/results for the live Prometheus query, Loki search, Tempo lookup and Grafana alert-state check. Note the data source and the evidence that identified the operation. Confirm the same findings through the dashboard or Explore drilldown. [Official Grafana MCP](https://github.com/grafana/mcp-grafana#usage)
3. Link the relevant revision and source/configuration lines. For telemetry noise, explain why the change corrects signal production, filtering, sampling or rule logic. For injected application failures, explain the observed cause and show that alerts and retained diagnostics still expose it.
4. Attach the matched baseline and optimized reports with the workload, window, actual units and denominator. Record alert firing, delivery and recovery, plus any missing evidence. Update the existing matrix rows only after verifying the runtime artifacts.
