"""Continuous fintech traffic & telemetry-noise generator."""

from __future__ import annotations

import argparse
import os
import random
import time
import uuid

import httpx

GATEWAY_URL = os.getenv("PAYMENT_GATEWAY_URL", "http://payment-gateway:8011")
LEDGER_URL = os.getenv("LEDGER_SERVICE_URL", "http://ledger-service:8012")
FRAUD_URL = os.getenv("FRAUD_SERVICE_URL", "http://fraud-check:8013")

CORRIDORS = ("upi_collect", "upi_qr", "imps", "card_3ds")
MERCHANT_TIERS = ("retail", "enterprise", "smb")


def run_tick(client: httpx.Client) -> None:
    """Send one burst of /health probes and fintech payments with unique user_ids."""
    for base in (GATEWAY_URL, LEDGER_URL, FRAUD_URL):
        try:
            client.get(f"{base}/health", timeout=2.0)
        except httpx.HTTPError:
            pass

    user_num = random.randint(1, 5000)
    is_high_value = random.random() < 0.08
    amount = round(random.uniform(5500.0, 24000.0), 2) if is_high_value else round(random.uniform(45.0, 850.0), 2)
    payload = {
        "user_id": f"usr_{user_num:05d}",
        "amount_inr": amount,
        "corridor": random.choice(CORRIDORS),
        "merchant_tier": random.choice(MERCHANT_TIERS),
        "customer_email": f"customer.{user_num}@example.in",
        "card_last4": f"{random.randint(1000, 9999)}",
    }
    try:
        client.post(f"{GATEWAY_URL}/pay", json=payload, timeout=5.0)
    except httpx.HTTPError:
        pass


def trigger_fault_replay(client: httpx.Client, duration_s: int = 20) -> None:
    """Replay all Track 2 fault modes briefly so teams can test post-optimization detection."""
    for mode in ("gateway_503", "slow_settlement", "silent_mismatch", "fraud_timeout"):
        print(f"[replay] setting fault mode -> {mode} ({duration_s}s)")
        client.post(f"{GATEWAY_URL}/admin/fault", json={"mode": mode}, timeout=3.0)
        deadline = time.time() + duration_s
        while time.time() < deadline:
            run_tick(client)
            time.sleep(0.5)
    client.post(f"{GATEWAY_URL}/admin/fault", json={"mode": "normal"}, timeout=3.0)
    print("[replay] restored fault mode -> normal")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--interval", type=float, default=float(os.getenv("TRAFFIC_INTERVAL_S", "0.75")))
    parser.add_argument("--replay-faults", action="store_true", help="Cycle through all production fault scenarios")
    parser.add_argument("--duration", type=int, default=15)
    args = parser.parse_args()

    print(f"traffic-gen starting target={GATEWAY_URL} interval={args.interval}s run={uuid.uuid4().hex[:6]}")
    with httpx.Client() as client:
        if args.replay_faults:
            trigger_fault_replay(client, duration_s=args.duration)
            return

        while True:
            run_tick(client)
            time.sleep(args.interval)


if __name__ == "__main__":
    main()
