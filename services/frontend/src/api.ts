export type Corridor = "upi_collect" | "upi_qr" | "imps" | "card_3ds";
export type MerchantTier = "retail" | "enterprise" | "smb";

export interface PayPayload {
  user_id: string;
  amount_inr: number;
  corridor: Corridor;
  merchant_tier: MerchantTier;
  customer_email: string;
  card_last4: string;
}

export interface PaySuccessResponse {
  status: string;
  tx_id: string;
  charged_inr: number;
  settled_inr: number;
  corridor: string;
}

export interface TxRecord {
  id: string;
  timestamp: string;
  user_id: string;
  corridor: Corridor;
  merchant_tier: MerchantTier;
  charged_inr: number;
  settled_inr: number | null;
  statusCode: number;
  durationMs: number;
  txId: string | null;
  errorDetail: string | null;
}

export interface ServiceStatus {
  key: "gateway" | "ledger" | "fraud";
  label: string;
  up: boolean;
  meta?: string;
}

export interface PaymentPreset {
  id: string;
  label: string;
  badge: string;
  payload: Partial<PayPayload>;
}

export const PAYMENT_PRESETS: PaymentPreset[] = [
  {
    id: "upi-retail",
    label: "UPI Retail",
    badge: "₹499",
    payload: {
      amount_inr: 499,
      corridor: "upi_collect",
      merchant_tier: "retail",
    },
  },
  {
    id: "enterprise-hv",
    label: "High-Value IMPS",
    badge: "₹14,500",
    payload: {
      amount_inr: 14500,
      corridor: "imps",
      merchant_tier: "enterprise",
    },
  },
  {
    id: "card-smb",
    label: "Card 3DS SMB",
    badge: "₹2,450",
    payload: {
      amount_inr: 2450,
      corridor: "card_3ds",
      merchant_tier: "smb",
    },
  },
  {
    id: "upi-qr",
    label: "UPI QR Quick",
    badge: "₹185",
    payload: {
      amount_inr: 185,
      corridor: "upi_qr",
      merchant_tier: "retail",
    },
  },
];

export async function submitPayment(payload: PayPayload): Promise<TxRecord> {
  const started = performance.now();
  const timestamp = new Date().toLocaleTimeString("en-IN", { hour12: false });

  try {
    const res = await fetch("/api/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const durationMs = Math.round(performance.now() - started);

    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }

    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : `Gateway returned HTTP ${res.status}`;
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp,
        user_id: payload.user_id,
        corridor: payload.corridor,
        merchant_tier: payload.merchant_tier,
        charged_inr: payload.amount_inr,
        settled_inr: null,
        statusCode: res.status,
        durationMs,
        txId: null,
        errorDetail: detail,
      };
    }

    const ok = data as unknown as PaySuccessResponse;
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      user_id: payload.user_id,
      corridor: payload.corridor,
      merchant_tier: payload.merchant_tier,
      charged_inr: Number(ok.charged_inr ?? payload.amount_inr),
      settled_inr: Number(ok.settled_inr ?? payload.amount_inr),
      statusCode: res.status,
      durationMs,
      txId: ok.tx_id ?? null,
      errorDetail: null,
    };
  } catch (err) {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      user_id: payload.user_id,
      corridor: payload.corridor,
      merchant_tier: payload.merchant_tier,
      charged_inr: payload.amount_inr,
      settled_inr: null,
      statusCode: 0,
      durationMs: Math.round(performance.now() - started),
      txId: null,
      errorDetail: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function checkAllServicesHealth(): Promise<ServiceStatus[]> {
  const targets: Array<{ key: ServiceStatus["key"]; label: string; url: string }> = [
    { key: "gateway", label: "Payment Gateway", url: "/health/gateway" },
    { key: "ledger", label: "Ledger Service", url: "/health/ledger" },
    { key: "fraud", label: "Fraud Check", url: "/health/fraud" },
  ];

  return Promise.all(
    targets.map(async (target) => {
      try {
        const res = await fetch(target.url, { cache: "no-store" });
        if (!res.ok) {
          return { key: target.key, label: target.label, up: false };
        }
        const json = (await res.json()) as { status?: string; entries?: number };
        const up = json.status === "ok";
        const meta =
          target.key === "ledger" && typeof json.entries === "number"
            ? `${json.entries} entries`
            : undefined;
        return { key: target.key, label: target.label, up, meta };
      } catch {
        return { key: target.key, label: target.label, up: false };
      }
    })
  );
}
