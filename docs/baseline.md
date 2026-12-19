# Capture the original Track 2 baseline

Profile A uses starter commit `33f78ae63ee3d8b74617bef110e13e16892c9321`. The baseline Compose overlay only scopes container names, binds the published ports to loopback, remaps Grafana to 3001 and makes the continuous traffic generator opt-in. The original application and all signal pipelines stay active.

## Start a fresh project

Use a working Linux Docker engine and Compose 2.24.4 or newer. Run from the repository root. Choose a new project name for a repeat capture and stop your preceding test project first so it releases the ports.

On the Team Forge Fire Windows laptop, the Virtual Machine Platform change requires a restart. After restarting, use Docker Desktop’s WSL 2 backend and complete its first-launch setup. If WSL still reports unavailable virtualization, check firmware virtualization before retrying. [Docker Desktop on Windows](https://docs.docker.com/desktop/setup/install/windows-install/) · [Microsoft WSL setup](https://learn.microsoft.com/en-us/windows/wsl/install)

```powershell
docker info --format '{{.OSType}}'
docker compose version
$baselineCompose = @('-p', 'signix-baseline', '-f', 'docker-compose.yml', '-f', 'compose.baseline.yml')
docker compose @baselineCompose config --quiet
docker compose @baselineCompose up --build -d
docker compose @baselineCompose ps
docker compose @baselineCompose exec -T payment-gateway pytest -q
```

Compose Grafana is at [127.0.0.1:3001](http://127.0.0.1:3001) and checkout is at [127.0.0.1:8080](http://127.0.0.1:8080). Use the shipped Grafana credentials for this isolated loopback baseline or pass your chosen `GF_SECURITY_ADMIN_USER` and `GF_SECURITY_ADMIN_PASSWORD` in the shell so both Compose and the collector use them. Leave the checkout and startup UIs idle during acquisition so the controlled runner supplies the traffic.

## Capture and review

```powershell
python scripts/capture_baseline.py
```

The default sends 120 seeded payment attempts at one-second intervals plus three health probes per tick. It snapshots Prometheus head series, sample ingestion and the request and INR series families. It then measures Loki log-line bytes and detects a synthetic cleartext PII canary, measures the Tempo distributor’s span ingress and replays the four original fault modes in separate windows. The incident observations include client symptoms, starter alert states, a trace lookup and correlated log count for one observed symptom, and a successful payment after reset. Starter alert observations are diagnostic and do not establish the optimized alerting acceptance criteria.

The collector waits for ingestion before reading backend totals. The Prometheus and Tempo throughput denominators include the fixed drain period. The Loki bytes query uses the traffic window so later arrival can settle without extending the event-time range. Repeat with the same workload and drain settings on a fresh project for the candidate comparison. The default run takes roughly seven minutes after the stack is ready.

Review `runs/A-*/report.json` for the precise timestamps, denominators, measurements and any evidence gaps. Capture the running image identities alongside the report with `docker compose @baselineCompose images --format json`. The baseline evidence is local and Git-ignored. A successful capture documents the original system’s behavior, including any unsafe conditions observed.

Stop the isolated project when you finish. The following leaves its data volumes intact so you can inspect them later.

```powershell
docker compose @baselineCompose down
```

## Compare the first optimized profile

Use fresh candidate volumes for the metric and log changes. The dashboard overlay provisions the volume and incident dashboards on port 3001. Stop the original project first to release the loopback ports, and keep its volumes and report.

```powershell
$baselineReport = 'runs/A-20261219T091430Z-72b05b/report.json'
$candidateCompose = @('-p', 'signix-candidate', '-f', 'docker-compose.yml', '-f', 'compose.baseline.yml', '-f', 'compose.dashboard.yml')
docker compose @candidateCompose up --build -d --wait
python scripts/capture_baseline.py --profile B --baseline-report $baselineReport
```

When B finishes, use its actual report path to update the [Telemetry volume dashboard](http://127.0.0.1:3001/d/signix-telemetry-volume):

```powershell
python scripts/update_dashboard_comparison.py $baselineReport 'runs/<candidate-run>/report.json'
```

Profile B tests metric and log optimization with the full trace stream and starter alert rules. The official optimized replay, tail sampling, and new alert rules have their own acceptance checks.
