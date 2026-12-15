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
  port: string;
  up: boolean;
  meta?: string;
}

export interface InvoiceItem {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  amount_inr: number;
  corridor: Corridor;
  merchant_tier: MerchantTier;
}

export const INVOICE_ITEMS: InvoiceItem[] = [
  {
    id: "ent-quota",
    sku: "INV-2041",
    title: "Enterprise API Clearing Pack",
    subtitle: "High-value settlement route",
    amount_inr: 14500,
    corridor: "imps",
    merchant_tier: "enterprise",
  },
  {
    id: "pos-renew",
    sku: "INV-2042",
    title: "POS Terminal Annual License",
    subtitle: "3DS merchant card billing",
    amount_inr: 2450,
    corridor: "card_3ds",
    merchant_tier: "smb",
  },
  {
    id: "upi-cart",
    sku: "INV-2043",
    title: "Retail Storefront Cart #884",
    subtitle: "Standard UPI collect flow",
    amount_inr: 499,
    corridor: "upi_collect",
    merchant_tier: "retail",
  },
  {
    id: "qr-express",
    sku: "INV-2044",
    title: "Express Counter QR Order",
    subtitle: "Instant QR micro-checkout",
    amount_inr: 185,
    corridor: "upi_qr",
    merchant_tier: "retail",
  },
];

export const CORRIDOR_OPTIONS: Array<{ id: Corridor; label: string; hint: string }> = [
  { id: "upi_collect", label: "UPI Collect", hint: "VPA / Handle" },
  { id: "upi_qr", label: "UPI QR", hint: "Scan & Pay" },
  { id: "imps", label: "IMPS Transfer", hint: "Bank Rail" },
  { id: "card_3ds", label: "Card 3DS", hint: "Visa / Mastercard" },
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
  const targets: Array<{
    key: ServiceStatus["key"];
    label: string;
    port: string;
    url: string;
  }> = [
    { key: "gateway", label: "payment-gateway", port: ":8011", url: "/health/gateway" },
    { key: "ledger", label: "ledger-service", port: ":8012", url: "/health/ledger" },
    { key: "fraud", label: "fraud-check", port: ":8013", url: "/health/fraud" },
  ];

  return Promise.all(
    targets.map(async (target) => {
      try {
        const res = await fetch(target.url, { cache: "no-store" });
        if (!res.ok) {
          return { key: target.key, label: target.label, port: target.port, up: false };
        }
        const json = (await res.json()) as { status?: string; entries?: number };
        const up = json.status === "ok";
        const meta =
          target.key === "ledger" && typeof json.entries === "number"
            ? `${json.entries} entries`
            : undefined;
        return { key: target.key, label: target.label, port: target.port, up, meta };
      } catch {
        return { key: target.key, label: target.label, port: target.port, up: false };
      }
    })
  );
}
