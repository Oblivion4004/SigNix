"""Measure the original or candidate Track 2 stack under matched synthetic traffic."""

import argparse
import base64
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import random
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import ProxyHandler, Request, build_opener
from uuid import uuid4


STARTER = "33f78ae63ee3d8b74617bef110e13e16892c9321"
ROOT = Path(__file__).resolve().parents[1]
GATEWAY, LEDGER, FRAUD = (f"http://127.0.0.1:{port}" for port in (8011, 8012, 8013))
GRAFANA, LOKI, PROMETHEUS, TEMPO = (
    f"http://127.0.0.1:{port}" for port in (3001, 3100, 9090, 3200)
)
LOKI_SELECTOR = '{service_name=~".+"}'
CANARY_EMAIL = "signix-baseline@example.invalid"
CANARY_CARD = "7391"
SPAN_COUNTER = "tempo_distributor_spans_received_total"
SAMPLE_COUNTER = "prometheus_tsdb_head_samples_appended_total"
OPEN = build_opener(ProxyHandler({}))


def request(url, *, payload=None, headers=None, accepted=(200,), response_headers=None):
    request_headers = dict(headers or {})
    body = None
    if payload is not None:
        body = json.dumps(payload).encode()
        request_headers["Content-Type"] = "application/json"
    try:
        response = OPEN.open(Request(url, data=body, headers=request_headers), timeout=10)
    except HTTPError as error:
        if error.code not in accepted:
            error.close()
            raise
        response = error
    with response:
        if response_headers is not None:
            response_headers.update(response.headers.items())
        return response.status, response.read()


def read_json(url, *, headers=None):
    return json.loads(request(url, headers=headers)[1])


def query(url, expression, timestamp=None, *, empty_is_zero=False):
    parameters = {"query": expression}
    if timestamp is not None:
        parameters["time"] = timestamp
    payload = read_json(f"{url}?{urlencode(parameters)}")
    if payload.get("status") != "success" or payload["data"]["resultType"] != "vector":
        raise ValueError(f"Expected a successful vector for {expression}")
    values = payload["data"]["result"]
    if not values and empty_is_zero:
        return 0.0
    if len(values) != 1:
        raise ValueError(f"Expected one series for {expression}, got {len(values)}")
    value = float(values[0]["value"][1])
    if not 0 <= value < float("inf"):
        raise ValueError(f"Invalid value for {expression}")
    return value


def prom(expression, timestamp=None):
    return query(f"{PROMETHEUS}/api/v1/query", expression, timestamp)


def loki(expression, timestamp, *, empty_is_zero=False):
    return query(
        f"{LOKI}/loki/api/v1/query", expression, f"{int(timestamp * 1e9)}",
        empty_is_zero=empty_is_zero,
    )


def tempo_spans():
    lines = request(f"{TEMPO}/metrics")[1].decode().splitlines()
    return sum(float(line.split()[1]) for line in lines if line.startswith(f"{SPAN_COUNTER}{{"))


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def validate_source():
    protected = ("services", "telemetry", "docker-compose.yml")
    if git("diff", "--name-only", STARTER, "--", *protected) or git(
        "ls-files", "--others", "--exclude-standard", "--", *protected
    ):
        raise ValueError("Original application, Compose file or telemetry inputs differ from the starter")


def wait_for_stack():
    paths = (
        f"{PROMETHEUS}/-/ready", f"{LOKI}/ready", f"{TEMPO}/ready",
        "http://127.0.0.1:12345/-/ready", "http://127.0.0.1:8080/health",
        f"{GATEWAY}/health", f"{LEDGER}/health", f"{FRAUD}/health",
    )
    deadline = time.monotonic() + 100
    while True:
        try:
            for url in paths:
                request(url)
            if prom(f"sum({SAMPLE_COUNTER}) or vector(0)") <= 0:
                if time.monotonic() >= deadline:
                    raise ValueError("Prometheus did not begin ingesting samples")
                time.sleep(2)
                continue
            break
        except URLError:
            if time.monotonic() >= deadline:
                raise
            time.sleep(2)
    grafana = read_json(f"{GRAFANA}/api/health")
    if grafana.get("version") != "11.4.0" or grafana.get("database") != "ok":
        raise ValueError("Expected a healthy starter Grafana 11.4.0 on port 3001")
    if read_json(f"{GATEWAY}/health").get("mode") != "normal":
        raise ValueError("Expected the baseline stack to start in normal mode")
    if prom("sum(fintech_http_requests_total) or vector(0)") != 0:
        raise ValueError("Expected fresh storage and no background payment traffic")


def payment(rng, sequence, *, high_value, gateway_root=False):
    trace_id = uuid4().hex
    amount_paise = rng.randint(550_000, 2_400_000) if high_value else rng.randint(4_500, 85_000)
    payload = {
        "user_id": f"signix_{sequence:05d}",
        "amount_inr": amount_paise / 100,
        "corridor": rng.choice(("upi_collect", "upi_qr", "imps", "card_3ds")),
        "merchant_tier": rng.choice(("retail", "enterprise", "smb")),
        "customer_email": CANARY_EMAIL,
        "card_last4": CANARY_CARD,
    }
    start = time.monotonic()
    headers = None if gateway_root else {"traceparent": f"00-{trace_id}-{uuid4().hex[:16]}-01"}
    response_headers = {}
    status, raw = request(
        f"{GATEWAY}/pay", payload=payload, accepted=(200, 502, 503, 504),
        headers=headers, response_headers=response_headers,
    )
    if gateway_root:
        trace_id = {key.lower(): value for key, value in response_headers.items()}.get("x-signix-trace-id", "")
        if len(trace_id) != 32 or int(trace_id, 16) == 0:
            raise ValueError("The gateway did not return a valid trace ID")
    response = json.loads(raw)
    return {
        "trace_id": trace_id, "http_status": status, "amount_paise": amount_paise,
        "charged_paise": round(response["charged_inr"] * 100) if status == 200 else None,
        "settled_paise": round(response["settled_inr"] * 100) if status == 200 else None,
        "elapsed_ms": round((time.monotonic() - start) * 1000),
    }


def set_fault(mode):
    _, raw = request(f"{GATEWAY}/admin/fault", payload={"mode": mode})
    if json.loads(raw).get("mode") != mode:
        raise ValueError(f"Gateway did not acknowledge {mode}")


def alert_observation():
    user = os.getenv("GF_SECURITY_ADMIN_USER", "admin")
    password = os.getenv("GF_SECURITY_ADMIN_PASSWORD", "admin")
    credentials = base64.b64encode(f"{user}:{password}".encode()).decode()
    try:
        payload = read_json(
            f"{GRAFANA}/api/prometheus/grafana/api/v1/rules",
            headers={"Authorization": f"Basic {credentials}"},
        )
        rules = [
            {"name": rule["name"], "state": rule.get("state"), "health": rule.get("health")}
            for group in payload["data"]["groups"] for rule in group["rules"]
        ]
        return {"status": "observed" if rules else "no_rules_returned", "rules": rules}
    except (URLError, ValueError, KeyError) as error:
        return {"status": "unavailable", "reason": str(error)}


def run_faults(report):
    expected = {
        "gateway_503": lambda case: case["http_status"] == 503,
        "slow_settlement": lambda case: case["http_status"] == 200 and case["elapsed_ms"] > 800,
        "fraud_timeout": lambda case: case["http_status"] == 502,
        "silent_mismatch": lambda case: (
            case["http_status"] == 200 and case["charged_paise"] != case["settled_paise"]
        ),
    }
    rng = random.Random(202619)
    cases = report["fault_observations"]
    gateway_root = report["profile"] == "D"
    for index, (mode, matches) in enumerate(expected.items()):
        start = time.time()
        try:
            set_fault(mode)
            attempts = [
                payment(rng, 10001 + index * 10 + attempt, high_value=not gateway_root, gateway_root=gateway_root)
                for attempt in range(10)
            ]
            time.sleep(15)
            observation = {
                "mode": mode, "started_unix": start, "attempts": attempts,
                "symptoms_observed_by_client": sum(matches(case) for case in attempts),
                "starter_alerts_during_fault": alert_observation(),
            }
            cases.append(observation)
        finally:
            set_fault("normal")
        recovered = payment(rng, 10101 + index, high_value=False, gateway_root=gateway_root)
        observation["recovery_payment"] = recovered
        observation["recovery_observed"] = (
            recovered["http_status"] == 200
            and recovered["charged_paise"] == recovered["settled_paise"] == recovered["amount_paise"]
        )
        time.sleep(35)
        observation["starter_alerts_after_reset"] = alert_observation()
        symptom = next((case for case in attempts if matches(case)), None)
        if symptom:
            trace_id = symptom["trace_id"]
            status, _ = request(f"{TEMPO}/api/traces/{trace_id}", accepted=(200, 404))
            observation["sample_tempo_trace_present"] = status == 200
            interval = int(time.time() - start) + 2
            observation["sample_correlated_log_lines"] = loki(
                f'sum(count_over_time({LOKI_SELECTOR} |= "{trace_id}"[{interval}s]))',
                time.time(), empty_is_zero=True,
            )


def measure(report, count, seed, interval):
    rng = random.Random(seed)
    span_start = tempo_spans()
    sample_start = prom(f"sum({SAMPLE_COUNTER})")
    start = time.time()
    first_tick = time.monotonic()
    payments = report["payments"]
    gateway_root = report["profile"] == "D"
    for index in range(count):
        for service in (GATEWAY, LEDGER, FRAUD):
            request(f"{service}/health")
        payments.append(payment(rng, index + 1, high_value=index % 12 == 0, gateway_root=gateway_root))
        time.sleep(max(0, first_tick + (index + 1) * interval - time.monotonic()))
    end = time.time()
    # Let application and Alloy batches arrive, then allow two Prometheus scrapes.
    time.sleep(35)
    span_delta = tempo_spans() - span_start
    sample_delta = prom(f"sum({SAMPLE_COUNTER})") - sample_start
    drained_end = time.time()
    if span_delta <= 0 or sample_delta <= 0 or any(
        case["http_status"] != 200
        or case["charged_paise"] != case["settled_paise"]
        or case["charged_paise"] != case["amount_paise"] for case in payments
    ):
        raise ValueError("Control workload did not yield healthy payments and increasing ingest counters")
    window = f"[{round((end - start) * 1000)}ms]"
    bytes_query = f"sum(bytes_over_time({LOKI_SELECTOR}{window}))"
    log_bytes = loki(bytes_query, end)
    if log_bytes <= 0:
        raise ValueError("No Loki log bytes observed during control workload")
    metric_families = {}
    for family in ("fintech_http_requests_total", "fintech_payment_volume_inr_total"):
        labels = ("user_id", "tx_id", "request_id", "instance_ip")
        metric_families[family] = {
            "series": prom(f"count({family})"),
            "label_distinct_values": {
                label: prom(f'count(count by ({label}) ({family}{{{label}!=""}})) or vector(0)')
                for label in labels
            },
            "total": prom(f"sum({family})"),
        }
    if round(metric_families["fintech_payment_volume_inr_total"]["total"] * 100) != sum(
        case["amount_paise"] for case in payments
    ):
        raise ValueError("Original INR metric did not reconcile to the controlled input")
    measurements = report["control_measurements"] = {
        "started_unix": start, "traffic_ended_unix": end, "drained_ended_unix": drained_end,
        "payment_status_counts": dict(Counter(case["http_status"] for case in payments)),
        "successful_payment_paise": sum(case["amount_paise"] for case in payments),
        "prometheus_head_series": prom("prometheus_tsdb_head_series"),
        "prometheus_appended_samples_delta": sample_delta,
        "prometheus_samples_per_second_including_drain": sample_delta / (drained_end - start),
        "prometheus_families": metric_families,
        "loki_log_bytes": log_bytes, "loki_bytes_per_second": log_bytes / (end - start),
        "loki_synthetic_pii_canary_matches": loki(
            f'sum(count_over_time({LOKI_SELECTOR} |= "{CANARY_EMAIL}" |= "card_last4={CANARY_CARD}"{window}))',
            end, empty_is_zero=True,
        ),
        "loki_masked_payment_log_matches": loki(
            f'sum(count_over_time({LOKI_SELECTOR} |= "request_headers_parsed" |= "email=[REDACTED]" |= "card_last4=[REDACTED]"{window}))',
            end, empty_is_zero=True,
        ),
        "loki_repetitive_debug_matches": loki(
            f'sum(count_over_time({LOKI_SELECTOR} |~ "heartbeat_ok|health_probe|payload_serialization_complete"{window}))',
            end, empty_is_zero=True,
        ),
        "tempo_received_spans_delta": span_delta,
        "tempo_spans_per_second_including_drain": span_delta / (drained_end - start),
    }
    if gateway_root:
        for stage in ("charged", "settled"):
            observed_paise = round(prom(f'sum(fintech_committed_volume_inr_total{{stage="{stage}"}})') * 100)
            if observed_paise != sum(case[f"{stage}_paise"] for case in payments):
                raise ValueError(f"Committed {stage} INR did not reconcile to the payment responses")
            measurements[f"{stage}_total_paise"] = observed_paise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=("A", "B", "D"), default="A")
    parser.add_argument("--baseline-report", type=Path, help="Captured profile A report, required for B and D")
    parser.add_argument("--payments", type=int, default=120)
    parser.add_argument("--seed", type=int, default=202619)
    parser.add_argument("--interval", type=float, default=1.0)
    args = parser.parse_args()
    if args.payments < 60 or args.interval < 0.5:
        parser.error("Use at least 60 payments and a minimum interval of 0.5 seconds")
    workload = {"payments": args.payments, "seed": args.seed, "interval": args.interval}
    baseline = None
    if args.profile == "A":
        validate_source()
    else:
        if args.baseline_report is None:
            parser.error("--baseline-report is required for candidate profiles")
        baseline = json.loads(args.baseline_report.read_text(encoding="utf-8"))
        if (
            baseline.get("profile") != "A"
            or baseline.get("status") != "captured"
            or baseline.get("source_sha") != STARTER
            or baseline.get("workload") != workload
        ):
            parser.error("A candidate needs a completed profile A baseline with the same workload")
    wait_for_stack()
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid4().hex[:6]
    output = ROOT / "runs" / f"{args.profile}-{run_id}" / "report.json"
    output.parent.mkdir(parents=True)
    report = {
        "profile": args.profile, "source_sha": STARTER, "checkout_sha": git("rev-parse", "HEAD"),
        "workload": workload, "payments": [], "fault_observations": [], "status": "incomplete",
    }
    if args.profile == "D":
        sources = (
            "telemetry/alloy/config.alloy", "telemetry/grafana/provisioning/alerting/payment-symptoms.yaml",
            "services/common/telemetry.py", "services/payment_gateway/app.py", "services/fraud_check/app.py",
            "services/ledger_service/app.py", "compose.optimized.yml", "scripts/capture_baseline.py",
        )
        report["source_sha256"] = {source: sha256((ROOT / source).read_bytes()).hexdigest() for source in sources}
    try:
        measure(report, args.payments, args.seed, args.interval)
        run_faults(report)
        if any(
            case["symptoms_observed_by_client"] == 0 or not case["recovery_observed"]
            for case in report["fault_observations"]
        ):
            raise ValueError("Required fault occurrence or recovery was not observed")
        if baseline is not None:
            before = baseline["control_measurements"]
            after = report["control_measurements"]
            report["baseline_run"] = args.baseline_report.parent.name
            report["reductions_percent"] = {
                metric: (1 - after[metric] / before[metric]) * 100
                for metric in (
                    "prometheus_head_series",
                    "prometheus_samples_per_second_including_drain",
                    "loki_log_bytes",
                    "tempo_spans_per_second_including_drain",
                )
                if before[metric] > 0
            }
            if any(
                number for family in after["prometheus_families"].values()
                for number in family["label_distinct_values"].values()
            ):
                raise ValueError("Candidate still exposes unbounded metric labels")
            if after["loki_synthetic_pii_canary_matches"]:
                raise ValueError("Candidate stored the raw synthetic PII canary")
            if after["loki_masked_payment_log_matches"] < args.payments:
                raise ValueError("Candidate is missing masked payment log controls")
            if after["loki_repetitive_debug_matches"]:
                raise ValueError("Candidate still stores repetitive DEBUG logs")
        report["status"] = "captured"
    except Exception as error:
        report["error"] = str(error)
        raise
    finally:
        pending = output.with_suffix(".tmp")
        pending.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        pending.replace(output)
        print(f"{report['status']}: {output}")


if __name__ == "__main__":
    main()
