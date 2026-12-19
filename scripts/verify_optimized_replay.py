"""Verify the organizer replay on the isolated optimized Compose project."""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from queue import Queue
import random
import subprocess
from threading import Thread
import time
from urllib.parse import urlencode

from capture_baseline import GRAFANA, LOKI, LOKI_SELECTOR, PROMETHEUS, TEMPO, payment, prom, read_json, request, set_fault


COMPOSE = ["docker", "compose", "-p", "signix-d", "-f", "docker-compose.yml", "-f", "compose.baseline.yml",
           "-f", "compose.dashboard.yml", "-f", "compose.optimized.yml", "--profile", "starter-traffic"]
SYMPTOMS = {
    "gateway_503": ("Payment gateway is returning 503", "payment_gateway_rejected"),
    "slow_settlement": ("Payment settlement exceeded 800 ms", "slow_settlement_observed"),
    "silent_mismatch": ("HTTP 200 payment has a settlement mismatch", "SILENT_SETTLEMENT_MISMATCH"),
    "fraud_timeout": ("Fraud dependency returned 504", "fraud_model_timeout"),
}
GRAPH_QUERIES = {
    "gateway_5xx_per_second": 'sum(rate(fintech_http_requests_total{service="payment-gateway",endpoint="/pay",status_code=~"5.."}[45s])) or vector(0)',
    "payment_p95_seconds": 'histogram_quantile(0.95, sum by (le) (rate(fintech_request_duration_seconds_bucket{service="payment-gateway",endpoint="/pay"}[45s])))',
    "mismatch_chart_increase": "sum(increase(fintech_silent_settlement_mismatch_total[60s])) or vector(0)",
    "alloy_payments_per_second": 'sum(rate(signix_red_calls_total{service_name="payment-gateway",span_name="POST /pay"}[45s]))',
}
USER = os.getenv("GF_SECURITY_ADMIN_USER", "admin")
PASSWORD = os.getenv("GF_SECURITY_ADMIN_PASSWORD", "admin")
HEADERS = {"Authorization": "Basic " + base64.b64encode(f"{USER}:{PASSWORD}".encode()).decode()}


def timestamp(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat()


def get_query(root, path, **parameters):
    return read_json(f"{root}{path}?{urlencode(parameters)}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def rule_snapshot():
    payload = read_json(f"{GRAFANA}/api/prometheus/grafana/api/v1/rules", headers=HEADERS)
    return {
        "time_unix": time.time(),
        "states": {rule["name"]: {"state": rule["state"], "health": rule["health"]}
                   for group in payload["data"]["groups"] for rule in group["rules"]},
    }


def logs_in_window(expression, start, end):
    values = get_query(LOKI, "/loki/api/v1/query_range", query=expression,
                       start=int(start * 1e9), end=int(end * 1e9), limit=1000)["data"]["result"]
    return [(int(ns) / 1e9, json.loads(line)) for stream in values for ns, line in stream["values"]]


def trace_evidence(trace_id):
    status, raw = request(f"{TEMPO}/api/traces/{trace_id}", accepted=(200, 404))
    if status == 404:
        return None
    data = json.loads(raw)
    blocks = data.get("batches", data.get("resourceSpans", []))
    spans = {}
    for block in blocks:
        service = next(attr["value"]["stringValue"] for attr in block["resource"]["attributes"] if attr["key"] == "service.name")
        for scope in block["scopeSpans"]:
            for span in scope["spans"]:
                spans[span["spanId"]] = (service, span["name"], span.get("parentSpanId"))
    roots = [item for item in spans.values() if not item[2]]
    return {
        "span_count": len(spans),
        "root_operations": [list(item[:2]) for item in roots],
        "missing_parents": sum(bool(parent) and parent not in spans for _, _, parent in spans.values()),
        "cross_service_edges": sorted({f"{spans[parent][0]} -> {service}" for service, _, parent in spans.values()
                                       if parent in spans and spans[parent][0] != service}),
    }


def collect_graphs(start, end):
    graphs = {}
    for name, expr in GRAPH_QUERIES.items():
        result = get_query(PROMETHEUS, "/api/v1/query_range", query=expr, start=start, end=end, step=5)["data"]["result"]
        graphs[name] = {"query": expr, "values": result[0]["values"] if result else []}
    return graphs


def verify_log_masking():
    script = """
import json
import time
from urllib.request import Request, urlopen

marker = 'signix_optimized_log_canary'
clock = str(time.time_ns())
body = marker + ' customer=sample@signix.invalid card_last4=6392'
payload = {'resourceLogs': [{'resource': {'attributes': [
    {'key': 'service.name', 'value': {'stringValue': 'signix-canary'}}
]}, 'scopeLogs': [{'logRecords': [
    {'timeUnixNano': clock, 'severityNumber': 13, 'severityText': 'WARN', 'body': {'stringValue': body}},
    {'timeUnixNano': clock, 'severityNumber': 5, 'severityText': 'DEBUG',
     'body': {'stringValue': 'heartbeat_ok ' + marker}}
]}]}]}
with urlopen(Request('http://alloy:4318/v1/logs', data=json.dumps(payload).encode(),
                     headers={'Content-Type': 'application/json'}), timeout=10) as response:
    assert response.status == 200
"""
    start = time.time()
    subprocess.run([*COMPOSE, "exec", "-T", "payment-gateway", "python", "-c", script], check=True, timeout=20)
    events = wait_for(20, lambda: logs_in_window(
        '{service_name="signix-canary"} |= "signix_optimized_log_canary"', start - 2, time.time()))
    require(events and len(events) == 1, "Expected only the WARN canary to survive")
    retained = events[0][1]
    require(retained["severity"] == "WARN" and "[REDACTED_EMAIL]" in retained["body"] and
            "[REDACTED_CARD]" in retained["body"] and "6392" not in retained["body"] and
            "@signix.invalid" not in retained["body"], "Alloy did not redact the retained WARN canary")
    return {"warn_retained": 1, "debug_retained": 0, "email_masked": True, "card_last4_masked": True}


def verify_control(report):
    bounds = report["control_measurements"]
    start, end, drain = (bounds[key] for key in ("started_unix", "traffic_ended_unix", "drained_ended_unix"))
    control = {}
    with ThreadPoolExecutor(max_workers=5) as pool:
        traces = list(pool.map(trace_evidence, (case["trace_id"] for case in report["payments"])))
    routine = [trace for case, trace in zip(report["payments"], traces) if case["amount_paise"] < 500_000]
    high = [trace for case, trace in zip(report["payments"], traces) if case["amount_paise"] >= 500_000]
    require(high and all(high), "A high-value control trace was dropped")
    require(all(trace["root_operations"] == [["payment-gateway", "POST /pay"]] and trace["missing_parents"] == 0
                for trace in traces if trace), "A retained control trace has an incomplete span tree")
    control["trace_retention"] = {
        "high_value": {"eligible": len(high), "retained": sum(bool(trace) for trace in high)},
        "routine": {"eligible": len(routine), "retained": sum(bool(trace) for trace in routine)},
    }
    span_calls = get_query(PROMETHEUS, "/api/v1/query", time=drain,
                           query="sum by (service_name) (signix_red_calls_total)")["data"]["result"]
    calls = {series["metric"]["service_name"]: int(series["value"][1]) for series in span_calls}
    expect = dict.fromkeys(("payment-gateway", "fraud-check", "ledger-service"), len(report["payments"]))
    require(calls == expect, f"Span-derived request totals did not reconcile: {calls}")
    duration = get_query(PROMETHEUS, "/api/v1/query", time=drain,
                         query="sum by (service_name) (signix_red_duration_seconds_count)")["data"]["result"]
    durations = {series["metric"]["service_name"]: int(series["value"][1]) for series in duration}
    require(durations == expect, "Span-derived duration observations did not reconcile")
    health = get_query(TEMPO, "/api/search", q='{ name =~ "GET /health.*" }', start=int(start), end=int(end), limit=20)
    require(not health.get("traces"), "Ordinary /health traces were still stored")
    cases = list(report["payments"])
    for fault in report["fault_observations"]:
        cases.extend([*fault["attempts"], fault["recovery_payment"]])
    business_queries = {
        "amount_paise": "sum(fintech_payment_volume_inr_total)",
        "charged_paise": 'sum(fintech_committed_volume_inr_total{stage="charged"})',
        "settled_paise": 'sum(fintech_committed_volume_inr_total{stage="settled"})',
    }
    business = {name: round(prom(query) * 100) for name, query in business_queries.items()}
    require(all(observed == sum(case[name] or 0 for case in cases) for name, observed in business.items()),
            "Attempted, charged or settled INR did not reconcile across the control and fault payments")
    mismatch = next(case for case in report["fault_observations"] if case["mode"] == "silent_mismatch")
    first_zero = prom("sum(fintech_silent_settlement_mismatch_total)", mismatch["started_unix"] - 1)
    mismatch_count = prom("sum(fintech_silent_settlement_mismatch_total)")
    require(first_zero == 0 and mismatch_count == mismatch["symptoms_observed_by_client"] > 0,
            "The first mismatch did not advance the already-scraped zero baseline")
    control.update(span_red_calls=calls, span_red_duration_observations=durations, health_traces=0,
                   healthy_graphs=collect_graphs(start, end), business_paise=business, log_masking=verify_log_masking(),
                   mismatch_counter={"before_first_fault": first_zero, "after_controlled_fault": mismatch_count})
    return control


def wait_for(wait_seconds, condition):
    deadline = time.monotonic() + wait_seconds
    while time.monotonic() < deadline:
        result = condition()
        if result:
            return result
        time.sleep(3)
    return None


def replay_deliveries(start):
    output = subprocess.check_output(["docker", "logs", "signix-d-alert-witness-1"], text=True, stderr=subprocess.DEVNULL)
    records = [json.loads(line) for line in output.splitlines() if line.startswith("{")]
    deliveries = {}
    for record in records:
        if datetime.fromisoformat(record["received_at"]).timestamp() >= start:
            for notice in record["alerts"]:
                deliveries.setdefault(notice["alert"], []).append({
                    **notice, "received_at": record["received_at"], "group_key": record["group_key"],
                })
    if all({item["status"] for item in deliveries.get(name, [])} >= {"firing", "resolved"}
           for name, _ in SYMPTOMS.values()):
        return deliveries
    return None


def official_replay(evidence):
    command = [*COMPOSE, "exec", "-T", "traffic-gen", "python", "-m", "services.traffic_gen.runner",
               "--replay-faults", "--duration", "15"]
    start = time.time()
    evidence["replay"] = {"start_unix": start, "command": command, "rule_snapshots": []}
    replay = evidence["replay"]
    pending = set(name for name, _ in SYMPTOMS.values())
    counters = {
        "http": 'sum(fintech_http_requests_total{service="payment-gateway",endpoint="/pay",status_code=~"5.."}) or vector(0)',
        "span": 'sum(signix_red_calls_total{service_name="payment-gateway",status_code="STATUS_CODE_ERROR"}) or vector(0)',
    }
    before = {name: prom(query) for name, query in counters.items()}

    def sample():
        snapshot = rule_snapshot()
        replay["rule_snapshots"].append(snapshot)
        pending.difference_update(name for name, state in snapshot["states"].items() if state["state"] == "firing")
        return not pending and set(snapshot["states"]) == set(name for name, _ in SYMPTOMS.values()) and all(
            state == {"state": "inactive", "health": "ok"} for state in snapshot["states"].values())

    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")
    try:
        def poll():
            sample()
            return process.poll() is not None

        require(wait_for(130, poll), "Organizer replay exceeded the local time limit")
        replay.update(exit_code=process.returncode, transcript=process.communicate()[0], fault_end_unix=time.time())
        require(process.returncode == 0 and "restored fault mode -> normal" in replay["transcript"],
                "Organizer replay did not complete and restore normal mode")
        require(wait_for(100, sample), f"Missing alert firing or recovery: {sorted(pending)}")
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=5)
        set_fault("normal")
    end = time.time()
    replay.update(end_unix=end, graphs=collect_graphs(start - 15, end))
    replay["gateway_5xx_observations"] = {name: int(prom(query) - before[name]) for name, query in counters.items()}
    counts = replay["gateway_5xx_observations"]
    require(counts["http"] == counts["span"] and counts["span"] > 0, "HTTP and span-derived 5xx counts disagreed")
    exemplars = get_query(PROMETHEUS, "/api/v1/query_exemplars", start=start, end=end,
                          query='signix_red_calls_total{service_name="payment-gateway",status_code="STATUS_CODE_ERROR"}')["data"]
    exemplar_ids = {entry["labels"]["trace_id"] for series in exemplars for entry in series["exemplars"]}
    require(exemplar_ids and all(trace_evidence(trace_id) for trace_id in exemplar_ids), "An error exemplar was missing its trace")
    replay["resolved_error_exemplars"] = sorted(exemplar_ids)
    deliveries = wait_for(20, lambda: replay_deliveries(start))
    require(deliveries, "The witness did not receive all firing and resolved notifications")
    for mode, (name, marker) in SYMPTOMS.items():
        events = logs_in_window(f'{LOKI_SELECTOR} |= "{marker}"', start, replay["fault_end_unix"])
        require(events, f"No independent symptom found for {mode}")
        symptom_traces = {entry["traceid"] for _, entry in events}
        with ThreadPoolExecutor(max_workers=5) as pool:
            trace_matches = dict(zip(symptom_traces, pool.map(trace_evidence, symptom_traces)))
        for trace in trace_matches.values():
            require(trace and trace["root_operations"] == [["payment-gateway", "POST /pay"]] and
                    not trace["missing_parents"], f"Missing critical trace or parent for {mode}")
            expected_edges = {"payment-gateway -> fraud-check"}
            if mode in {"slow_settlement", "silent_mismatch"}:
                expected_edges.add("payment-gateway -> ledger-service")
            require(set(trace["cross_service_edges"]) == expected_edges, f"Unexpected dependency edges for {mode}")
        if mode == "silent_mismatch":
            ledger = logs_in_window(f'{LOKI_SELECTOR} |= "ledger_amount_divergence"', start, replay["fault_end_unix"])
            require(symptom_traces <= {entry["traceid"] for _, entry in ledger}, "A mismatched payment lacks its ledger audit record")
        delivered = deliveries[name]
        first_symptom = min(clock for clock, _ in events)
        firing = [item for item in delivered if item["status"] == "firing"]
        latency = datetime.fromisoformat(firing[0]["received_at"]).timestamp() - first_symptom
        evidence["faults"][mode] = {
            "symptom_log_count": len(events), "distinct_traces": trace_matches, "first_symptom_at": timestamp(first_symptom),
            "notifications": delivered, "first_delivery_seconds": latency,
        }


def live_mcp(binary, evidence):
    env = dict(os.environ, GRAFANA_URL=GRAFANA, GRAFANA_USERNAME=USER, GRAFANA_PASSWORD=PASSWORD)
    command = [binary, "--transport", "stdio", "--disable-write", "--usage-stats", "disabled",
               "--enabled-tools", "prometheus,loki,tempo,alerting,api"]
    start = time.time()
    with subprocess.Popen(command, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, text=True, encoding="utf-8") as mcp:
        queue = Queue()

        def pump():
            for line in mcp.stdout:
                queue.put(json.loads(line))

        Thread(target=pump, daemon=True).start()
        counter = 0

        def call(method, params, *, notification=False):
            nonlocal counter
            counter += 1
            payload = dict(jsonrpc="2.0", method=method, params=params)
            if not notification:
                payload["id"] = counter
            mcp.stdin.write(json.dumps(payload) + "\n")
            mcp.stdin.flush()
            if not notification:
                while True:
                    response = queue.get(timeout=25)
                    if response.get("id") == counter:
                        require("error" not in response, f"MCP {method} returned an error: {response.get('error')}")
                        return response["result"]

        try:
            initialized = call("initialize", {"protocolVersion": "2025-03-26", "capabilities": {},
                                               "clientInfo": {"name": "signix-replay-evidence", "version": "1"}})
            call("notifications/initialized", {}, notification=True)
            evidence["mcp"] = {"server": initialized["serverInfo"], "calls": {}}
            set_fault("silent_mismatch")
            case = payment(random.Random(42), 99990, high_value=False, gateway_root=True)
            require(case["http_status"] == 200 and case["charged_paise"] != case["settled_paise"], "MCP test lacked a mismatch")
            trace_id = case["trace_id"]
            require(wait_for(35, lambda: trace_evidence(trace_id)), "MCP test trace never reached Tempo")
            require(wait_for(30, lambda: rule_snapshot()["states"][SYMPTOMS["silent_mismatch"][0]]["state"] == "firing"),
                    "MCP test mismatch alert did not fire")
            tools = {
                "query_prometheus": {"datasourceUid": "prometheus", "expr": GRAPH_QUERIES["mismatch_chart_increase"],
                                     "queryType": "instant", "startTime": timestamp(time.time())},
                "query_loki_logs": {"datasourceUid": "loki", "logql": f'{LOKI_SELECTOR} |= "{trace_id}"',
                                    "startRfc3339": timestamp(start), "endRfc3339": timestamp(time.time()), "limit": 12},
                "get_tempo_trace": {"datasourceUid": "tempo", "trace_id": trace_id},
                "grafana_api_request": {"method": "GET", "endpoint": "/api/prometheus/grafana/api/v1/rules"},
            }
            evidence["mcp"]["case"] = case
            for tool, arguments in tools.items():
                result = call("tools/call", {"name": tool, "arguments": arguments})
                require(not result.get("isError") and result.get("content"), f"MCP tool {tool} failed")
                text = "\n".join(item.get("text", "") for item in result["content"])
                checks = {"query_prometheus": '"data"', "query_loki_logs": "SILENT_SETTLEMENT_MISMATCH",
                          "get_tempo_trace": trace_id, "grafana_api_request": SYMPTOMS["silent_mismatch"][0]}
                require(checks[tool] in text, f"MCP tool {tool} did not return the expected signal")
                evidence["mcp"]["calls"][tool] = {"arguments": arguments, "observed": checks[tool], "checked_at": timestamp(time.time())}
        finally:
            set_fault("normal")
            mcp.stdin.close()
            mcp.terminate()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate_report", type=Path)
    parser.add_argument("--mcp-binary", required=True)
    args = parser.parse_args()
    report = json.loads(args.candidate_report.read_text(encoding="utf-8"))
    if report.get("status") != "captured" or report.get("profile") != "D":
        parser.error("A captured optimized profile D report is required")
    output = args.candidate_report.with_name("optimized-replay.json")
    evidence = {"status": "incomplete", "report": args.candidate_report.as_posix(), "faults": {}}
    try:
        evidence["control"] = verify_control(report)
        print("Verified matched workload and retained trace trees.", flush=True)
        subprocess.run([*COMPOSE, "up", "-d", "--no-deps", "--no-build", "traffic-gen"], check=True, timeout=45)
        official_replay(evidence)
        print("Organizer replay, four rule lifecycles, and correlated traces verified.", flush=True)
        live_mcp(args.mcp_binary, evidence)
        require(wait_for(100, lambda: all(state == {"state": "inactive", "health": "ok"}
                                         for state in rule_snapshot()["states"].values())), "Rules did not recover after live MCP")
        start = time.time()
        start_state = rule_snapshot()
        time.sleep(30)
        end_state = rule_snapshot()
        require(start_state["states"] == end_state["states"] and all(state["state"] == "inactive" for state in end_state["states"].values()),
                "The healthy observation window had an active alert")
        stable_graphs = collect_graphs(start, end_state["time_unix"])
        require(all(float(value) == 0 for metric in ("gateway_5xx_per_second", "mismatch_chart_increase")
                    for _, value in stable_graphs[metric]["values"]), "Errors or mismatches were recorded during recovery")
        require(any(float(value) > 0 for _, value in stable_graphs["alloy_payments_per_second"]["values"]),
                "The recovery window did not have payment traffic")
        evidence["stable"] = {"start_unix": start, "end_unix": end_state["time_unix"],
                              "rules": [start_state, end_state], "graphs": stable_graphs}
        evidence["status"] = "verified"
    except Exception as error:
        evidence["error"] = str(error)
        raise
    finally:
        output.write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
        print(f"{evidence['status']}: {output}", flush=True)


if __name__ == "__main__":
    main()
