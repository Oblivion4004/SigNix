# SigNix development plan

Team Forge Fire · Grafana Observability Hackathon 2026 · Track 2, The Cost of Noise

## Decision and current blockers

Team Forge Fire approved this planning brief and authorized development. Profile A is saved with its image identities in `runs/A-20261219T091430Z-72b05b/`. Profile B is running with the first metrics and log changes and live Grafana dashboards. Its matched report, metric reconciliation, Alloy canary and incident evidence are in `runs/B-20261219T092539Z-9098c4/`. Keep A’s run and volumes for the profile D comparison.

Deliver all five official Track 2 requirements against the original KuberPay application. Use the team repository, keep the stock Docker versions, and capture profile A before optimizing. The optimized stack, original replay, provisioned dashboards and live Grafana MCP evidence are the critical path. Build the Python safety gate as an additional innovation once that path is secured. The engineering target is **3 hours 55 minutes** on a prepared laptop with three parallel workstreams. Docker installation, image pulls, reboot or proxy fixes can add time. The prepared workflow is in [docs/baseline.md](docs/baseline.md), and live capture is pending a working Docker daemon.

The official guide was read in full through its plain-text export. Both starter documents were read in full. The guide requires a laptop Compose setup, real runtime proof, the official Grafana MCP server, and five equally weighted judging criteria. It allows AI coding tools and work in a team-owned fork or copy. The Track 2 statement gives the precise five deliverables and disqualifies blind dropping or disabled pipelines without measured savings and live fault diagnosis. [Official guide](https://docs.google.com/document/d/1Ep6EFWcbVkXREUzx44D675pUKyrD5oW47tHTDHS46RA/export?format=txt) · [Track 2 problem statement](https://github.com/grafanamumbai/cost-of-noise/blob/33f78ae63ee3d8b74617bef110e13e16892c9321/PROBLEM_STATEMENT.md) · [Starter README](https://github.com/grafanamumbai/cost-of-noise/blob/33f78ae63ee3d8b74617bef110e13e16892c9321/README.md)

Use the [requirements traceability matrix](REQUIREMENTS_TRACEABILITY.md) to track required implementation files, reproducible tests, runtime evidence and completion for every official deliverable. Close rows only after live verification. A local config validation or a profile verdict alone does not close an official row.

The supplementary judging guidance adds evidence expectations to these phases. Use the existing dashboards, replay, and official Grafana MCP to explain where telemetry noise or a payment failure originates and why the telemetry changes preserve diagnosis. Keep injected application behavior available for replay. SigNix remains a pre-deployment configuration safety gate. [Judging investigation guide](docs/demo.md)

### Remaining implementation order

| Order | Work and exit condition |
| --- | --- |
| Start in parallel | Build the two Phase 6 dashboards and an opt-in Grafana provisioning overlay against the starter datasource UIDs. Keep them outside the original telemetry tree and baseline Compose invocation. Validate the rendered model and dashboard definitions. Runtime provisioning, links and measured comparison remain open. |
| 1 · Original baseline | Restart the workstation and start Docker Desktop, or use an available Linux Docker host. Start the unchanged A project, run the collector, and save image identities, workload windows and per-signal measurements. Use the same host for the optimized comparison. |
| 2–3 · Signal optimization | After A is captured, bound metric dimensions while reconciling RED and INR. Filter Loki noise and mask PII while retaining critical logs. Derive pre-sampling RED, retain critical traces, verify an exemplar drilldown, and compare observed ingestion with A. |
| 4 · Actionable alerting | Provision the four symptom rules and grouped delivery. Verify state and receiver timestamps for firing and recovery, with a healthy control. |
| 6 · Dashboard and judging verification | Populate and verify the dashboards with real measurements, complete the evidence links, configure official `mcp-grafana`, and run the original replay against the optimized stack. Save all four incident records, live investigation results and recovery evidence. |
| 5 · Additional SigNix gate | Once mandatory verification is secured, wire profile orchestration and backend assertions. Run comparable candidates, test restoration, and rank only candidates whose required checks passed. |

Team Forge Fire asked to start implementation. Capturing the original stack remains the gate for deploying changes to signal collection.

The candidate dashboard overlay provisions both dashboards on Grafana 11.4.0. The volume dashboard compares the matched A/B runs: 39.1% fewer Prometheus head series, 26.2% fewer samples/sec and 43.7% fewer Loki log bytes. The incident dashboard uses live Prometheus, Loki and Tempo data. Official MCP v2.10.0 retrieved live metrics, logs, traces and rule state with a Viewer service account. Profile D’s official replay and next-phase alert verification are still pending.

### Initial repository and host audit

| Check | Observed result and implication |
| --- | --- |
| Personal repository | `Oblivion4004/SigNix` is public and empty. GitHub metadata advertises `main`, but `git ls-remote --symref` succeeded with no refs. There is no branch tip, commit history or fork ancestry to build on. |
| Workspace | Current directory contains two QuietStack PDFs and one presentation. Git reports that the directory is outside a repository. There is no local branch, status or remote configuration to audit. |
| Organizer history | The only advertised branch is `main`, with five commits at head `33f78ae63ee3d8b74617bef110e13e16892c9321`. History covers the initial traps, volume permissions, alert/link fixes plus CI, then two frontend commits. Source and config audit uses this revision. |
| Windows and capacity | Windows 11 Home, 15.7 GiB usable RAM, about 207 GiB free on C:. Hypervisor present and WSL 3.0.5 installed with zero registered distros. Optional Virtual Machine Platform feature state could not be queried without elevation. |
| Docker | Docker, Compose, Podman and nerdctl were absent from PATH, the standard Docker Desktop executable was absent, and no Docker service or process was observed. Linux image pulls, container-to-container connectivity, readiness, configuration syntax and telemetry behavior remain unverified. Use a prepared teammate laptop if this host cannot run Docker promptly. |
| Grafana and ports | Native Grafana 13.4.0 is healthy and listening on port 3000. The starter binds 3000, 3100, 3200, 4317, 4318, 8011–8013, 8080, 9090 and 12345. Only 3000 had a listener among those and the proposed 3001 when checked. Publish the container as `127.0.0.1:3001:3000` and bind the other host interfaces to loopback or keep them internal. Keep service DNS and internal ports. Recheck ports and Windows reserved ranges if Docker reports a bind failure. |
| Local tooling | Git 2.56.0 and uv available. PATH Python is 3.14.6. The Python launcher did not list 3.12. Use the starter’s Python 3.12 container or an explicit Python 3.12 environment. `mcp-grafana` was absent from PATH. |

[Team repository](https://github.com/Oblivion4004/SigNix) · [Organizer history](https://github.com/grafanamumbai/cost-of-noise/commits/main/) · [Compose file](https://github.com/grafanamumbai/cost-of-noise/blob/33f78ae63ee3d8b74617bef110e13e16892c9321/docker-compose.yml) · [Docker Desktop Windows requirements](https://docs.docker.com/desktop/setup/install/windows-install/)

**Recommended setup after approval.** Use the organizer-permitted personal-copy option for the existing empty URL. Clone the starter into a fresh `SigNix` subdirectory, rename the clone remote to `upstream`, add `origin` pointing to the personal repository, and set an unusable push URL on `upstream` while leaving its fetch URL intact. Verify `git status --short --branch`, `git remote -v`, `git remote get-url --push origin`, `git log --oneline --all`, and `git merge-base --is-ancestor 33f78ae63ee3d8b74617bef110e13e16892c9321 HEAD`. Create the team development branch locally. With explicit authorization for a remote write, seed personal `main` with the exact starter commit before publishing team commits. Avoid a README-only initial commit, squashing starter history, force-pushing, or replacing the existing GitHub repository.

### Starter architecture and gaps

| Area | Source findings |
| --- | --- |
| KuberPay | `services/frontend/` serves a React/Vite checkout through Nginx with same-origin payment and health proxies. `services/payment_gateway/app.py` orchestrates fraud and ledger. `services/ledger_service/app.py` holds an in-memory 500-entry deque. `services/fraud_check/app.py` simulates scoring and intermittent timeouts. Checkout, health and fault contracts can stay intact. |
| OTel and Prometheus | `services/common/telemetry.py` wires FastAPI and HTTPX spans, OTLP logs with correlation, and native counters/histograms. Request counter labels include the four unbounded identifiers. Payment volume has per-user and per-transaction series and adds attempted INR even on failed payments. Histogram labels are already bounded. Input corridor and merchant tier accept arbitrary strings. Alloy’s scrape target also defines `service`, so inspect potential `exported_service` conflicts. Card/email are present in debug fields. |
| Alloy, Loki, Tempo | `telemetry/alloy/config.alloy` passes all scraped samples into Prometheus remote write and sends all OTLP traces and logs to Tempo and Loki through bypass stages. Configured batch, SDK flush and Tempo trace-idle delays affect windows. There is no trace filtering, sampling or spanmetrics. Inspect the actual Loki record shape and severity keys before writing Alloy regexes. Python stderr also logs messages, so mask at source for candidate console logs while proving Alloy replacement with an isolated synthetic OTLP canary. |
| Faults | `POST /admin/fault` changes one global mode. Gateway 503 is intermittent and represents a simulated acquiring-bank rejection without a separate bank service. Slow settlement delays the gateway before ledger dispatch. Fraud response 504 can appear as gateway 502. Silent mismatch returns HTTP 200 and posts a reduced INR amount. The gateway supplies a mismatch audit and counter, and the ledger independently detects amount divergence. Current gateway mismatch telemetry runs before the ledger acknowledges. |
| Grafana and backends | `telemetry/grafana/provisioning/` provisions data sources plus two duplicate/tiny latency thresholds, traffic-present noise and a TSDB-series warning. No provisioned dashboards, actionable notification policy, or MCP configuration. Prometheus already enables remote-write reception and exemplar storage. Grafana already defines an exemplar field named `trace_id` and Loki/Tempo link templates. Verify actual exemplar field names and log link parsing. Prometheus currently scrapes itself and Alloy, so add consistent backend metering or read backend counters directly during the baseline and every candidate. |
| Traffic, tests, CI | `services/traffic_gen/runner.py` has random request mix, background traffic and sequential replay without recovery assertions. The README replay command can add traffic on top of the background generator. Current tests check the old high-cardinality labels and happy/mismatch behavior. CI uses Python 3.12, Node 22, `pytest -q`, frontend `npm ci && npm run build`, and `docker compose config --quiet`. No live stack acceptance test. |
| Dependencies | Compose pins Alloy **1.5.1**, Prometheus **3.0.1**, Loki **3.3.2**, Tempo **2.6.1** and Grafana **11.4.0**. Build tags are `python:3.12-slim`, `node:22-alpine`, `nginx:1.27-alpine`. Backend pins include FastAPI 0.115.6, Uvicorn 0.32.1, HTTPX 0.28.1, prometheus-client 0.21.1, OTel core/exporter 1.29.0, instrumentation 0.50b0, Pydantic 2.10.4 and Pytest 8.3.4. Frontend versions are locked by `package-lock.json`. Record resolved image digests in runs. Pin PyYAML and an official MCP release when verified. |

[Service source](https://github.com/grafanamumbai/cost-of-noise/tree/33f78ae63ee3d8b74617bef110e13e16892c9321/services) · [Telemetry configuration](https://github.com/grafanamumbai/cost-of-noise/tree/33f78ae63ee3d8b74617bef110e13e16892c9321/telemetry) · [CI workflow](https://github.com/grafanamumbai/cost-of-noise/blob/33f78ae63ee3d8b74617bef110e13e16892c9321/.github/workflows/ci.yml)

## Architecture

**Keep the organizer’s stack.** Extend the existing KuberPay checkout, payment gateway, fraud check, ledger and traffic generator in place. Preserve their service roles, payment and settlement behavior, HTTP routes, synthetic traffic, and official fault replay. Keep Grafana Alloy, Prometheus, Loki, Tempo and Grafana as the observability stack. Limit changes to telemetry instrumentation, pipeline configuration, alerting, dashboards and verification. The optional SigNix runner uses the existing service and backend APIs.

### Local endpoints

These are configured host URLs. Use the workstation mapping when running the prepared baseline overlay. It remaps Grafana because the native Windows installation used port 3000 at the last host check. Compose clients keep using service names and internal ports. [Starter Compose](docker-compose.yml) · [Workstation baseline overlay](compose.baseline.yml) · [Grafana data sources](telemetry/grafana/provisioning/datasources/datasources.yaml)

| Component | Stock Compose host | Workstation baseline host |
| --- | --- | --- |
| KuberPay checkout | `http://localhost:8080` | `http://127.0.0.1:8080` |
| Payment gateway | `http://localhost:8011` | `http://127.0.0.1:8011` |
| Ledger service | `http://localhost:8012` | `http://127.0.0.1:8012` |
| Fraud check | `http://localhost:8013` | `http://127.0.0.1:8013` |
| Grafana | `http://localhost:3000` | `http://127.0.0.1:3001` |
| Grafana Alloy UI | `http://localhost:12345` | `http://127.0.0.1:12345` |
| Prometheus | `http://localhost:9090` | `http://127.0.0.1:9090` |
| Loki | `http://localhost:3100` | `http://127.0.0.1:3100` |
| Tempo HTTP API | `http://localhost:3200` | `http://127.0.0.1:3200` |

The traffic generator runs as a Compose service without a published port. It is opt-in for controlled baseline measurements and must be running in the selected optimized project before running the unchanged organizer self-test. Grafana queries Tempo at `http://tempo:3200` inside Compose. Alloy exports spans to Tempo’s internal OTLP receiver.

### Telemetry and verification flow

```mermaid
flowchart LR
  Checkout["KuberPay checkout"] --> Gateway["Payment gateway"]
  Traffic["Starter traffic generator"] --> Gateway
  Gateway --> Fraud["Fraud check"]
  Gateway --> Ledger["Ledger"]
  Runner["Optional SigNix CLI"] -->|"workload and fault controls"| Gateway
  Gateway -->|"metrics, logs and traces"| Alloy["Grafana Alloy"]
  Fraud --> Alloy
  Ledger --> Alloy
  Alloy -->|"native metrics and pre-sampling RED"| Prom["Prometheus"]
  Alloy -->|"redacted evidence logs"| Loki["Loki"]
  Alloy -->|"retained complete traces"| Tempo["Tempo"]
  Prom --> Grafana["Grafana and Unified Alerting"]
  Loki --> Grafana
  Tempo --> Grafana
  Grafana -->|"firing and resolved delivery"| Witness["Local webhook witness"]
  Grafana --> MCP["Official Grafana MCP"]
  Runner -->|"backend and alert assertions"| Grafana
  Runner -->|"measured run evidence"| Reports["JSON reports and comparison metrics"]
  Reports --> Prom
```

The runner queries Prometheus, Loki and Tempo directly for authoritative evidence and queries Grafana for rule state. It watches a small Compose-network webhook receiver for actual delivery. The same Python process can expose the completed comparison metrics to Prometheus or write a textfile scraped by a small local service. Use stable profile, signal, scenario and assertion labels and a run timestamp value. Keep trace IDs and case-level details in reports and data links. Startup need only one Compose project at a time. Start with JSON and atomic writes. A FastAPI API or SQLite index would add little for four profiles on one laptop.

### Profiles and promotion

| Profile | Behavior |
| --- | --- |
| A · Original | Pinned original application telemetry, Alloy pass-through, and noisy rules. Host isolation and common workload only. Use as the measured comparator and run all safety assertions. |
| B · Metrics and logs | Bounded metrics, log cleaning, actionable alerts and shared exemplar instrumentation. Full trace stream. |
| C · Metrics and traces | Bounded metrics, health filtering, pre-sampling RED/exemplars, tail sampling and actionable alerts. Original Loki behavior. PII canaries are expected to reveal why this profile may be unsafe. |
| D · Combined | Bounded metrics, log hygiene, trace optimization and actionable alerts. Main judging candidate. |

Apply the same pass criteria to all profiles. Generate verdicts only from observed evidence. B can qualify for incident safety if all mandatory safety checks pass. Show whether each deliverable is demonstrated in the judging checklist. A and C may fail PII checks and still supply useful measurements. Apply declared rates to matched observed inputs and recommend the minimum among passing, comparable runs. If no profile qualifies, return no recommendation. Prioritize verifying D against the complete official checklist regardless of the ranking.

### Measurement and verdict contract

- Use fixed counts and schedule for routine, high-value, and health traffic. Seed the request mix and record actual responses, outcomes and timing. Disable the background generator during controlled runs. Use one bounded incident at a time, pause for recovery, and allow for app randomness in 503 and fraud outcomes. Require a minimum observed cohort per scenario, then fail on timeout if it never materializes. Send uniquely assigned, sampled W3C test trace IDs for lookups, and cross-check the IDs across actual Loki records and Tempo waterfalls.
- Use a fresh Compose project with isolated named volumes or explicitly clean the owned test project between runs. Remove fixed `container_name` values in the team copy so project names isolate instances. Make project, port and volume ownership explicit in the runner. Use fixed replay, warm-up, measurement, recovery and ingest-drain windows. Record request counts, case mix, actual duration, UTC time boundaries, and backend restarts or queue drops. Treat a reset, saturation, incomplete scrape or insufficient workload as invalid evidence. Compare matched healthy cost windows and publish incident-window measurements with their observed denominators.
- Prometheus evidence includes `prometheus_tsdb_head_series`, scoped counts/label cardinality for both families, and `rate(prometheus_tsdb_head_samples_appended_total[...])` on an adequate window. Head series are time-dependent, so establish clean and equally aged storage. Expect a whole-stack vs fintech-only difference. Compare completed requests, 5xx and INR from boundary snapshots and an independent ledger of benchmark responses. For original one-sample series, use raw cumulative snapshots at defined boundaries rather than relying on per-series rates. Preserve attempted volume semantics and verify charged/settled amounts and mismatch independently. Pre-initialize the bounded acceptance dimensions before testing first-event counter changes.
- Loki evidence is total bytes from `sum(bytes_over_time(...))` over the window, bytes/second and optional lines/second. Prove ingestion of the canary event itself, absence of the raw synthetic email and card value from Loki and candidate stdout, and presence of replacement markers. Confirm required WARN, ERROR and audit event completeness by expected event ID or trace ID. Report Loki bytes as stored log-line bytes observed through LogQL.
- Tempo evidence uses the `tempo_distributor_spans_received_total` delta over a controlled drained interval, reported as spans/sec and spans per payment. Pair that ingress counter with healthy exports, zero observed rejections/discards in the run and persisted trace lookups. Measure eligible routine retention directly using trace IDs and report retained/attempted counts and uncertainty around an 8% setting. Target about 400 independent routine traces if the laptop supports it. A small cohort can be inconclusive. Check the expected service/operation/parent chain and status or business attributes for every observed critical case in the acceptance corpus. Validate exemplars via Prometheus `/api/v1/query_exemplars` and a Grafana drilldown to an existing retained critical trace. Healthy exemplars can refer to sampled-out traces. [Tempo 2.6.1 distributor source](https://github.com/grafana/tempo/blob/v2.6.1/modules/distributor/distributor.go)
- Compare earliest symptom timestamps, rule firing and resolution, and webhook receipt timestamps. Use the first actual qualifying symptom for the primary latency and report injection-to-receipt separately. Require genuine receipt and recovery and show the measured 60-second target for each fault. A miss is recorded as such, with any practical exception documented and the timing check unmet. Evaluate the clean control, threshold safety, and query/data health. Never use injection flags as detection evidence.
- Record manifest IDs, inputs, expected and actual results, query ranges, sanitized snippets, and evidence links in `runs/<run_id>/report.json`. Compute reduction as `(baseline - candidate) / baseline` with equal units and valid nonzero baseline. Report native series, samples/sec, log bytes and spans/sec. For the default local ranking, average each profile's ratio to A for active series, Loki bytes and Tempo spans on the same replay basis, with equal one-third weights. Treat the score as a modeled cost proxy and show weights plus sensitivity if close. A currency estimate needs explicit dated rate assumptions, usage-unit conversions, billing interval, retention, plan/region if relevant, and any omitted fees or allowances. Without credible rates, publish the proxy and usage reduction.
- The CLI fails a required check on missing, unavailable, ambiguous, untested or incomparable evidence. Report reasons including authentication and ingestion delay failures. Bound polling with deadlines. Write artifacts atomically. Use a single-run lock and durable restoration state. Reset the fault in a cleanup path on errors and interrupt. For a killed process, the next invocation reconciles state before starting. Tear down only the owned candidate and smoke-check the recorded safe project/configuration. During bootstrap with no qualified digest, stop the candidate and fail closed. Never point the runner at the judging instance.

[Prometheus 3.0 query API](https://prometheus.io/docs/prometheus/3.0/querying/api/) · [Loki API](https://grafana.com/docs/loki/latest/reference/loki-http-api/) · [Tempo instrumentation](https://grafana.com/docs/tempo/latest/operations/monitor/)

### Incident evidence

| Scenario | Detection signal | Diagnosis and recovery proof |
| --- | --- | --- |
| `gateway_503` | Payment /pay 503 count or ratio with sufficient traffic and high-value context. | Gateway 503, `payment_gateway_rejected` and `upstream_bank_503` reason, correlated gateway trace. Report the simulated acquiring-bank failure from gateway evidence. Verify post-reset successful payments and alert resolution. |
| `slow_settlement` | p95 and/or a measured >800 ms settlement-operation counter. | Observed elapsed settlement wait, structured WARN, and span timed around the actual wait, then ledger commit. Expect latency after reset to return to the control bound and alert to resolve. |
| `fraud_timeout` | Fraud service 504/timeout rate, independently of gateway 502. | Fraud timeout log and error span with gateway parent/client and fraud server linkage. Confirm fraud calls succeed again and the alert resolves. |
| `silent_mismatch` | Increase in the bounded, observed settlement mismatch counter, including a caller receiving HTTP 200. | Audit log plus ledger divergence with matching trace and transaction identifiers and unequal charged/settled INR. Base new audit semantics on ledger-confirmed divergence and preserve the existing HTTP/business behavior. Require a clean equal-INR payment and resolved notification. |

## MVP schedule and phase gates

The **235-minute** target assumes a working Compose engine and warm images, with one operator for the single laptop stack, one engineer for the signal pipelines, and one for dashboards, MCP and automation. Parallel work can use separate local copies of the team repository. Run A early and qualify D using the official verification path. Run the remaining profile comparisons when the official path is secured. A single developer, cold images or persistent pin incompatibility can exceed four hours.

| Wall-clock window | Phase | Dependency |
| --- | --- | --- |
| 00–25 min | 1 · Repo setup, isolated Compose and original baseline | Approval and working Linux Docker |
| 25–90 min | 2 · Metrics/logs and 3 · Tracing in parallel | Baseline saved |
| 35–115 min | 4 · Alert and incident evidence | Agreed signal names and seeded replay |
| 60–235 min | 6 · Dashboards, MCP and official replay | Draft panels and smoke-test MCP early. Live qualification depends on phases 2–4 and the optimized stack. |
| Remaining time after official verification | 5 · Additional profile runner and serial evaluation | Start when official work and evidence are secured. Reserve 40+ minutes for timed profile runs if available. |

### Phase 1 · Repository setup and original baseline (25 min on prepared host)

- **Objective and tasks.** Verify the team checkout and exact ancestry. Confirm `docker info`, `docker compose version` and Linux containers. Keep signal rules and application behavior stock for A. Make a host-only overlay for the Grafana port and other isolated ports. Use a fresh volume namespace, verify health and run the controlled routine workload before changing telemetry. Replay all A cases under the same eventual gates so evidence gaps are recorded.
- **Files and dependencies.** Adopt `AGENTS.md` and `DEVELOPMENT_PLAN.md` in the personal copy. Add `compose.signix.yml` and an environment example as needed. A host overlay must replace the stock `ports` sequence with `!override` (Compose 2.24.4+) or use the equivalent direct edit in the local runner’s staged Compose copy. Verify the rendered model contains exactly one Grafana mapping on 3001. Use Git, stock images and a temporary workload specification. An operator can use raw documented HTTP queries while the CLI is being written. [Compose merge rules](https://docs.docker.com/reference/compose-file/merge/#replace-value)
- **Verification and output.** Use `docker compose config --quiet`, `docker compose up --build -d`, `docker compose ps`, `docker compose exec payment-gateway pytest -q`, health probes and saved baseline backend responses. Use the starter replay command only for a smoke check when it will not interfere with controlled traffic. Export A’s manifest and per-signal baseline before applying any candidate.
- **Judging acceptance.** Keep a representative source reference and query result for each starter noise cause seen during the baseline, including payment log volume, expanding label sets, and overlapping alert rules. Use the same measurement scope in the optimized run to show the effect of the fix.
- **Risk and rollback.** Port conflict, registry/proxy failure, stale volumes, host virtualization or bind mounts. Reclaim only the owned test project. Use a fresh directory outside OneDrive if file synchronization interferes with mounts. Preserve the baseline artifacts. Done when the stock workload completes and comparable baseline queries and incident observations are saved.

### Phase 2 · Bounded metrics and log hygiene (45–55 min)

- **Objective and tasks.** Aggregate counters and histograms at source, bound corridor/tier using known values plus an unknown bucket, and retain status and service semantics. Keep attempted-volume accounting and add explicit charged/settled observations where needed. Use Alloy severity-aware drop rules for repeated heartbeat and health noise, plus structured field and message masking. Explicitly retain WARN, ERROR and the mismatch audit. Verify candidate application logs do not leak the synthetic PII outside Loki.
- **Files and dependencies.** `services/common/telemetry.py`, app callers, affected tests in `services/tests/`, and `telemetry/alloy/config.alloy`. Requires phase 1 baseline, native metrics, and real Alloy-to-Loki record shape.
- **Verification and output.** Run `pytest -q`, check Alloy parsing with `alloy fmt /etc/alloy/config.alloy` in the pinned image, and boot the staged config with `alloy run` using the isolated Compose project. Alloy 1.5.1 predates the standalone `validate` command. Inspect readiness, component health and export counters, then query Prometheus series/rates and Loki byte and canary queries. Assert bounded series under many unique IDs, exact request/error counts and INR to the paise, no collision or ingestion errors, required events searchable, and visible redaction in a retained canary. Update the trap test on the candidate path from required high-cardinality labels to absence and accurate totals. [Alloy 1.5.1 CLI](https://github.com/grafana/alloy/tree/v1.5.1/docs/sources/reference/cli)
- **Judging acceptance.** Explain which emitted dimensions create new series and which log classes account for excess payment noise. After restarting the candidate, rerun the high-uniqueness workload and log controls to show that the instrument and Alloy changes persist. Pair the reductions with reconciled business totals and retained, correlated payment error and audit examples.
- **Risk and rollback.** Dropping labels after collection can collapse multiple counters into duplicate samples. Masking the wrong field can preserve cleartext or break correlation. Revert the source/Alloy candidate together, keeping it isolated during remediation. Done when live metrics and Loki proof are captured with their measurement windows.

### Phase 3 · Metric-first tracing and exemplars (55–65 min)

- **Objective and tasks.** Capture actual OTel route, HTTP status and span kind. Exclude successful health-only traces, protect health failures, and normalize names before spanmetrics. Select SERVER spans and the required business-operation spans by role for RED. Send cumulative spanmetrics through Alloy’s Prometheus exporter/remote write before tail sampling, with explicit short flushing and exemplars. That branch covers all eligible requests. Configure OR retention for observed 5xx/error, trace latency >800 ms, high-value (initial proposal INR 5,000 or more) and ledger-confirmed mismatch. Use 8% only for eligible routine successes. Prefer explicit observed boolean/value markers supported by the pin. Bound trace buffers and account for slow spans and exporter flush.
- **Files and dependencies.** `telemetry/alloy/config.alloy`, Grafana data source provisioning, and targeted span attributes in service sources. Keep the existing Prometheus exemplar setting. Start from tagged Alloy docs. Use an identical signal contract with phase 4.
- **Verification and output.** Validate Alloy and inspect component health. Use Tempo trace-by-ID, TraceQL and accepted-span counters. Query Prometheus exemplars, align the Grafana exemplar field with the emitted label, and follow an actual exemplar to all expected spans. Check RED and status totals vs the workload, sampling rate and denominator, no orphaned critical traces, and lower accepted spans/sec.
- **Judging acceptance.** From a gateway error or latency signal, locate the corresponding client span and downstream server span when the downstream service received the call. Use measured duration and service or operation identity to locate the problem. Treat a transport error as such only when client telemetry supports it. Show that the same evidence remains available after routine traces are sampled.
- **Risk and rollback.** Late spans, unstable span names, exporter conversion, duplicate IDs/status families and buffer eviction can cause silent gaps. Revert to retained complete traces with pre-sampling RED while diagnosing. Done when all critical test traces and linkage are present, routine sampling is measured, and the Tempo savings and exemplar proof are saved. [Alloy 1.5.1 spanmetrics](https://github.com/grafana/alloy/blob/v1.5.1/docs/sources/reference/components/otelcol/otelcol.connector.spanmetrics.md) · [Alloy 1.5.1 tail sampling](https://github.com/grafana/alloy/blob/v1.5.1/docs/sources/reference/components/otelcol/otelcol.processor.tail_sampling.md)

### Phase 4 · Actionable alerting (65–80 min)

- **Objective and tasks.** Add actual settlement timing evidence, use the fraud service signal and gateway 503 symptom, and validate mismatch against ledger confirmation. Remove or explicitly delete provisioned legacy UIDs in the candidate. Implement four actionable rules, stable grouping by team/severity/incident, runbook annotations and a local webhook receiver. Start tuning with the starter’s 10s app scrape, about 10s rule evaluation and a short group wait. Check pending durations, early first-event visibility and recovery windows against the 60s target.
- **Files and dependencies.** Service symptom instrumentation, `telemetry/grafana/provisioning/alerting/`, `signix/webhook.py` and `docs/demo.md`. Requires metric schema and pinned Grafana 11.4.0.
- **Verification and output.** Restart candidate provisioning, inspect legacy rule removal and datasource query health, poll Grafana’s loaded rule state, and verify raw firing/resolved webhook receipts for all four faults during controlled replay. Compare a healthy window and confirm actual symptom context and no paging on harmless traffic.
- **Judging acceptance.** Show the overlapping or overly sensitive legacy rule definitions and observed state history, then compare the provisioned rules over equivalent healthy and fault windows. Demonstrate that healthy traffic avoids duplicate notifications while gateway, fraud, settlement and mismatch symptoms still trigger the relevant alert and recover on reset.
- **Risk and rollback.** Alert provisioning can leave stale rule UIDs in an existing Grafana database. Short windows can miss a first event or flap. Restore the prior tested rule/config revision or use fresh candidate storage. Done when expected rules fire and recover with real notification timing recorded.

### Phase 5 · Additional profile validation and rollback (90–140 min including timed replay)

- **Objective and tasks.** Once the mandatory verification path is secured, implement the CLI, allow-listed YAML profile schema, serial isolated Compose application and recovery, seeded workload and manifest, independent backend checks, numeric comparisons, reasoned verdicts and cost ranking. Run D first, then B/C. Complete profile A evaluation from original captures or rerun the pinned original if required observations are missing. Verify a restoration after every candidate.
- **Files and dependencies.** `signix/`, `profiles/*.yaml`, `tests/test_signix.py`, `compose.signix.yml`, requirements and ignored `runs/`. Use Python 3.12, HTTPX, PyYAML plus the running Compose stack.
- **Verification and output.** Planned entry point `python -m signix run --profiles A,D,B,C`. Run `python -m pytest tests -q` for parsing, timeout/missing evidence, ranking and recovery. Simulate a query timeout and interrupted replay and check the emitted verdict and post-cleanup state. Produce a JSON report, evidence links and actual savings and recommendation from valid runs.
- **Judging acceptance.** Show how the gate links a verdict to an observed symptom, a retained log or trace and a measured cost delta. Report missing diagnostic evidence as a failed check. Keep cleanup limited to restoring the test configuration and resetting replay state.
- **Risk and rollback.** Cross-profile volume reuse, duplicated load, silent backend errors and too-short runs can produce false savings. Stop the owned project and recover by recorded config, version and health checks. Done when all four profiles have actual verdicts, required failures include evidence/reasons and a verified restoration is demonstrated.

### Phase 6 · Dashboard, MCP and live rehearsal (90–110 min overlapping)

- **Objective and tasks.** Provision a small cost/quality overview and an incident diagnostics dashboard. Wire live Prometheus, Loki, Tempo and measured report metrics. Launch a pinned official Grafana MCP release in read-only mode with a scoped Grafana service account. When launched from the host use the remapped port 3001. A client in Compose uses `http://grafana:3000`. Confirm actual support for Prometheus, Loki, Tempo and Grafana managed alert state versus Grafana 11.4.0. If a convenience alert tool only lists definitions, verify a supported Grafana rule-state GET via the MCP API tool. Use Tempo search and by-ID lookup against the pinned backend. Rehearse all four faults and prepare silent mismatch as the first live demo.
- **Files and dependencies.** Use `compose.dashboard.yml` and `candidate/grafana/` for candidate dashboard provisioning, alongside `docs/demo.md` and a planned host MCP config example without credentials. Runtime qualification requires actual dashboard data, alert artifacts, the optimized configuration and a compatible MCP client/server pair. Preserve the organizer’s `services/traffic_gen/runner.py` replay entry point, `traffic-gen` service, four faults and gateway API.
- **Verification and output.** Recreate Grafana to demonstrate provisioning, check datasource UIDs, populate panels from live measurements, and follow a Prometheus exemplar and Loki link to the same live Tempo trace. Run the unchanged starter self-test `docker compose exec traffic-gen python -m services.traffic_gen.runner --replay-faults --duration 15` against the optimized stack and preserve both its transcript and independent evidence for all four modes. Trigger a judging-style live incident through `POST /admin/fault`. Through official MCP run a live metric query, a correlated Loki search, a real Tempo lookup and an alert-state call during activation and recovery. Preserve sanitized queries and timestamps and leave only the verified demo configuration running with the fault reset.
- **Judging acceptance.** Use [the existing investigation paths](docs/demo.md) in rehearsal. The presenter can explain detection, cross-signal correlation, the cause, the source/configuration change, and the measured effect. An unmatched query or a link to a missing critical trace is an evidence gap. Archive actual query results and evidence links in the traceability matrix before closing the affected check.
- **Risk and rollback.** MCP may expose a tool that a pinned backend or local viewer cannot call. Smoke-test near initial boot, verify the actual response, and adjust the official release, tool or permissions if required. Revert provisioning via the versioned Grafana files. Done when the team can reproduce the full live diagnosis and measured savings from a clean startup. [Official Grafana MCP](https://github.com/grafana/mcp-grafana#usage)

## Dashboard and judging coverage

Use two dashboards with stable data source UIDs. The overview shows measured cost and reliability KPIs, a profile/verification table and three compact trend rows for Prometheus cardinality and samples, Loki bytes and hygiene counts, and Tempo spans and retention. The incident dashboard shows alert lifecycle, service RED and charged-vs-settled INR. Reuse these panels for the supplementary scenarios. Link each incident panel or alert annotation to a time-scoped Explore query and retained evidence, and point to the matching investigation query in the demo guide. Add explicit data-window labels and `Pending` or `No evidence` for missing data.

| Official category | Marks | Phase | Evidence at judging |
| --- | ---: | --- | --- |
| Instrumentation and Signal Collection | 20 | 2, 3, 4 | Bounded native and span-derived telemetry, service identity, preserved WARN/ERROR/audit, positive PII mask tests. |
| Distributed Tracing and Correlation | 20 | 3, 4, 6 | Gateway → fraud → ledger waterfall on a qualifying transaction, actual Loki trace ID and clickable Prometheus exemplar. Show both retention cohorts. |
| Metrics, Cardinality and Cost / Business SLIs | 20 | 1, 2, 3, 6 | Matched before/after head series, samples/sec, Loki bytes, Tempo spans/sec and reconciled INR. Explain workload and denominators. |
| Reliability, SLOs and Alerting | 20 | 4, 6 | Four symptom-based rules, clean control, firing and recovery plus grouped delivery timestamps. Real silent HTTP 200 mismatch evidence. |
| Grafana Dashboards and Live Demo | 20 | 6 | Provisioned dashboards, official replay, live incident, live MCP queries for the four signal types and correct diagnosis. |
| **Total** | **100** | | Evidence targets from the official guide. |

## Stretch plan

Allow another 60–120 minutes once required runtime evidence has been secured. First repeat A and D with multiple seeds, report variance, and exercise crash recovery. Next add an explicitly selected aggressive negative control that suppresses a known diagnostic signal in an isolated project, prove a reasoned failure, and destroy or stop the test stack before judging. Then automate a compact CI smoke mode. Consider SQLite for repeated report history and FastAPI only if a demonstrated need for concurrent report readers or interactive control justifies either. Keep the reproducible CLI and JSON as the primary entry point.

## Proposed team repository layout

```text
SigNix/
  AGENTS.md
  DEVELOPMENT_PLAN.md
  REQUIREMENTS_TRACEABILITY.md
  docker-compose.yml
  compose.baseline.yml
  compose.dashboard.yml
  compose.signix.yml
  candidate/grafana/                opt-in dashboard definitions and provider
  services/                         existing KuberPay application and tests
  telemetry/
    alloy/config.alloy
    prometheus/prometheus.yml
    loki/loki.yaml
    tempo/tempo.yaml
    grafana/provisioning/{alerting,dashboards,datasources}/
  profiles/{A,B,C,D}.yaml
  signix/                           CLI, replay, backend queries and local webhook
  tests/test_signix.py
  docs/demo.md
  runs/                             local ignored run evidence
```

The repository audit above records the planning snapshot. The existing team repository was subsequently seeded with the original five commits and the baseline overlay and collector were prepared in the team checkout. Application and telemetry optimization begins after a successful live profile A capture.

## Deferred decision

- **Baseline and judging hosts.** Team Forge Fire is keeping the host choice open. Choose a host before starting the baseline capture and confirm the judging host before rehearsal. On each chosen machine, verify the Linux Docker engine and available ports, then use the matching endpoint map to set the Grafana URL for MCP. Capture paired baseline and optimized measurements on the same host. If the live demo uses a different laptop, carry the paired reports and verify the optimized stack again there.
