"""Publish measured baseline and candidate results to the Grafana volume dashboard."""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path


DASHBOARD = Path(__file__).resolve().parents[1] / "candidate/grafana/dashboards/telemetry-volume.json"
MEASURES = (
    ("prometheus_head_series", "Prometheus head series", ",.0f"),
    ("prometheus_samples_per_second_including_drain", "Prometheus samples/sec", ",.2f"),
    ("loki_log_bytes", "Loki log bytes", ",.0f"),
    ("loki_bytes_per_second", "Loki log bytes/sec", ",.2f"),
    ("tempo_spans_per_second_including_drain", "Tempo spans/sec", ",.2f"),
)


def read_report(path: Path, profile: str) -> dict:
    report = json.loads(path.read_text(encoding="utf-8"))
    if report.get("profile") != profile or report.get("status") != "captured":
        raise ValueError(f"{path} is not a captured profile {profile} report")
    return report


def window(report: dict) -> str:
    measurements = report["control_measurements"]
    start = datetime.fromtimestamp(measurements["started_unix"], timezone.utc)
    end = datetime.fromtimestamp(measurements["traffic_ended_unix"], timezone.utc)
    return f"{start:%Y-%m-%d %H:%M:%S} to {end:%H:%M:%S} UTC"


def comparison_markdown(baseline: dict, candidate: dict | None) -> str:
    before = baseline["control_measurements"]
    after = candidate["control_measurements"] if candidate else {}
    lines = [
        f"**Profile A** · {baseline['workload']['payments']} payments · {window(baseline)}",
        f"**Profile {candidate['profile']}** · {window(candidate)}" if candidate else "**Candidate** · Awaiting measured comparison",
        "",
        f"| Signal | Original A | Candidate {candidate['profile'] if candidate else 'pending'} | Reduction |",
        "| --- | ---: | ---: | ---: |",
    ]
    for key, label, spec in MEASURES:
        original = before[key]
        value = after.get(key)
        value_text = format(value, spec) if value is not None else "Pending"
        reduction = f"{(1 - value / original):.1%}" if value is not None and original > 0 else "—"
        lines.append(f"| {label} | {format(original, spec)} | {value_text} | {reduction} |")
    lines.extend(("", "Samples/sec and spans/sec include the drain interval."))
    if candidate and candidate["profile"] == "B":
        lines.append("Profile B keeps the full trace stream.")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path, nargs="?")
    args = parser.parse_args()
    baseline = read_report(args.baseline, "A")
    candidate = None
    if args.candidate:
        candidate = json.loads(args.candidate.read_text(encoding="utf-8"))
        if candidate.get("profile") not in {"B", "D"} or candidate.get("status") != "captured":
            parser.error("The candidate must be a captured B or D report")
    if candidate and (
        candidate["workload"] != baseline["workload"]
        or candidate["source_sha"] != baseline["source_sha"]
        or candidate.get("baseline_run") != args.baseline.parent.name
    ):
        parser.error("The candidate must reference the supplied baseline and use its workload")

    dashboard = json.loads(DASHBOARD.read_text(encoding="utf-8"))
    panels = dashboard["panels"]
    comparison = next((panel for panel in panels if panel["id"] == 5), None)
    if comparison is None:
        bottom = max((panel["gridPos"]["y"] + panel["gridPos"]["h"] for panel in panels), default=0)
        comparison = {
            "id": 5,
            "title": "Measured profile comparison",
            "type": "text",
            "gridPos": {"x": 0, "y": bottom, "w": 24, "h": 10},
            "options": {"mode": "markdown"},
        }
        panels.append(comparison)
    comparison["options"]["content"] = comparison_markdown(baseline, candidate)
    pending = DASHBOARD.with_suffix(".tmp")
    pending.write_text(json.dumps(dashboard, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    pending.replace(DASHBOARD)
    print("Updated the provisioned Grafana comparison from captured run evidence.")


if __name__ == "__main__":
    main()
