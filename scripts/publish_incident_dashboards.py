"""Provision the captured incident comparison and verified recovery view."""

import argparse
import csv
from datetime import datetime, timezone
from io import StringIO
import json
from math import isfinite
from pathlib import Path

from update_dashboard_comparison import DASHBOARD
from verify_optimized_replay import SYMPTOMS


RECORDED = {"type": "grafana-testdata-datasource", "uid": "signix-recorded"}
COLORS = {"before": "#b68470", "after": "#7195bf", "neutral": "#8198b4"}


def utc(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat(timespec="milliseconds")


def csv_target(columns, rows):
    content = StringIO()
    writer = csv.writer(content, lineterminator="\n")
    writer.writerow(columns)
    writer.writerows(rows)
    return {"refId": "A", "datasource": RECORDED, "scenarioId": "csv_content", "csvContent": content.getvalue()}


def panel(panel_id, title, visualization, x, y, width, height, **settings):
    return {"id": panel_id, "title": title, "type": visualization,
            "gridPos": {"x": x, "y": y, "w": width, "h": height}, **settings}


def color(unit, fixed_color, maximum=None):
    defaults = {"unit": unit, "min": 0, "color": {"mode": "fixed", "fixedColor": fixed_color}}
    if maximum is not None:
        defaults["custom"] = {"axisSoftMax": maximum}
    return {"defaults": defaults, "overrides": []}


def note(panel_id, title, y, body):
    return panel(panel_id, title, "text", 0, y, 24, 4, options={"mode": "markdown", "content": body})


def link(title, uid):
    return {"title": title, "type": "link", "url": f"/d/{uid}", "keepTime": False}


def dashboard(uid, title, start, end, links, panels):
    output = DASHBOARD.with_name(f"{uid.removeprefix('signix-')}.json")
    result = {
        "uid": uid, "title": f"SigNix · {title}", "editable": False, "schemaVersion": 39, "version": 1,
        "tags": ["signix", "track-2"], "timezone": "utc", "time": {"from": utc(start), "to": utc(end)},
        "links": links, "panels": panels,
    }
    pending = output.with_suffix(".tmp")
    pending.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    pending.replace(output)
    print(output)


def measured_rows(record, shift):
    return [(utc(float(clock) + shift), float(value) if isfinite(float(value)) else "")
            for clock, value in record["values"]]


def comparison(before, result):
    replay = result["replay"]
    start = replay["start_unix"] - 15
    shift = start - before["start_unix"]
    end = max(replay["end_unix"], before["end_unix"] + shift)
    items = [note(1, "Recorded fault exercises", 0,
                  "**Before · Profile B controlled exercise** and **After · Profile D organizer replay**. "
                  "The plots align the start of each exercise to the same UTC axis. Traffic and fault order differ. "
                  "Open Telemetry savings for the matched A/D workload comparison.")]
    trends = (
        ("gateway_5xx_per_second", "Gateway HTTP 5xx", "reqps"),
        ("payment_p95_seconds", "Payment p95 latency", "s"),
        ("mismatch_chart_increase", "Detected settlement mismatches", "short"),
    )
    for row, (key, title, unit) in enumerate(trends):
        sets = [measured_rows(before["graphs"][key], shift), measured_rows(replay["graphs"][key], 0)]
        maximum = max((value for values in sets for _, value in values if value != ""), default=1)
        for col, (name, values) in enumerate(zip(("before", "after"), sets)):
            description = ""
            if key == "mismatch_chart_increase":
                description = "Prometheus estimates the increase over the previous 60 seconds. The start can include earlier traffic."
            items.append(panel(2 + row * 2 + col, f"{name.title()} · {title}", "timeseries", col * 12, 4 + row * 7,
                               12, 7, datasource=RECORDED, fieldConfig=color(unit, COLORS[name], maximum),
                               description=description, targets=[csv_target(("Time", title), values)]))

    before_alerts, after_alerts = [], []
    for mode, (rule, _) in SYMPTOMS.items():
        label = mode.replace("_", " ")
        snapshot = next(item for item in before["legacy_alert_snapshots"] if item["mode"] == mode and item["phase"] == "during")
        count = sum(rule["state"] == "firing" for rule in snapshot["rules"]) if snapshot["status"] == "observed" else ""
        before_alerts.append((label, count))
        states = {item["status"] for item in result["faults"][mode]["notifications"] if item["alert"] == rule}
        after_alerts.append((label, int("firing" in states), int("resolved" in states)))
    items.extend((
        panel(8, "Before · Legacy alerts firing at captured checks", "barchart", 0, 25, 12, 8,
              description="A blank bar means the rule-state snapshot was unavailable.", datasource=RECORDED,
              fieldConfig=color("short", COLORS["before"]),
              targets=[csv_target(("Fault", "Legacy rules firing"), before_alerts)]),
        panel(9, "After · Actionable alert deliveries", "barchart", 12, 25, 12, 8, datasource=RECORDED,
              fieldConfig={"defaults": {"min": 0, "max": 4, "decimals": 0}, "overrides": [
                  {"matcher": {"id": "byName", "options": field},
                   "properties": [{"id": "color", "value": {"mode": "fixed", "fixedColor": tone}}]}
                  for field, tone in (("Fired", "red"), ("Resolved", "green"))]},
              targets=[csv_target(("Fault", "Fired", "Resolved"), after_alerts)]),
    ))
    dashboard("signix-before-after", "Before and after", start, end,
              [link("Verified recovery", "signix-stable"), link("Telemetry savings", "signix-telemetry-volume")], items)


def recovery(result):
    stable = result["stable"]
    start, end = stable["start_unix"], stable["end_unix"]
    replay = result["replay"]
    replay_link = f'/d/signix-incident-evidence?from={int(replay["start_unix"] * 1000)}&to={int(replay["end_unix"] * 1000)}'
    items = [note(1, "Verified recovery window", 0,
                  f"All four symptom rules were healthy and inactive during the recorded check. "
                  f"[Open the associated organizer replay]({replay_link}). "
                  "Use Incident evidence to inspect current optimized telemetry.")]
    queries = (
        ("Gateway HTTP 5xx", "reqps", "gateway_5xx_per_second"),
        ("Payment p95 latency", "s", "payment_p95_seconds"),
        ("Detected settlement mismatches", "short", "mismatch_chart_increase"),
        ("Payments observed by Alloy", "reqps", "alloy_payments_per_second"),
    )
    for index, (title, unit, key) in enumerate(queries):
        fields = color(unit, COLORS["neutral"])
        if key in {"gateway_5xx_per_second", "mismatch_chart_increase"}:
            fields["defaults"]["max"] = 1
        items.append(panel(index + 2, title, "timeseries", 12 * (index % 2), 4 + 8 * (index // 2), 12, 8,
                           datasource=RECORDED, fieldConfig=fields,
                           targets=[csv_target(("Time", title), measured_rows(stable["graphs"][key], 0))]))
    items.append(panel(6, "Current actionable rules", "alertlist", 0, 20, 24, 7,
                       options={"viewMode": "list", "groupMode": "default", "maxItems": 12,
                                "stateFilter": dict.fromkeys(("firing", "pending", "error", "noData", "normal"), True)}))
    dashboard("signix-stable", "Verified recovery", start, end,
              [link("Before and after", "signix-before-after"), link("Incident evidence", "signix-incident-evidence")], items)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before_timeline", type=Path)
    parser.add_argument("optimized_evidence", type=Path)
    args = parser.parse_args()
    before = json.loads(args.before_timeline.read_text(encoding="utf-8"))
    result = json.loads(args.optimized_evidence.read_text(encoding="utf-8"))
    if result.get("status") != "verified":
        parser.error("A verified optimized replay report is required")
    comparison(before, result)
    recovery(result)


if __name__ == "__main__":
    main()
