import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Landmark,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  XCircle,
} from "lucide-react";
import {
  checkAllServicesHealth,
  CORRIDOR_OPTIONS,
  Corridor,
  INVOICE_ITEMS,
  MerchantTier,
  PayPayload,
  ServiceStatus,
  submitPayment,
  TxRecord,
} from "./api";

const INITIAL_SERVICES: ServiceStatus[] = [
  { key: "gateway", label: "payment-gateway", port: ":8011", up: false },
  { key: "ledger", label: "ledger-service", port: ":8012", up: false },
  { key: "fraud", label: "fraud-check", port: ":8013", up: false },
];

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function randomUserId(): string {
  return `usr_${Math.floor(10000 + Math.random() * 89999)}`;
}

export default function App() {
  const [selectedSku, setSelectedSku] = useState<string>(INVOICE_ITEMS[0].sku);
  const [form, setForm] = useState<PayPayload>({
    user_id: "usr_10420",
    amount_inr: INVOICE_ITEMS[0].amount_inr,
    corridor: INVOICE_ITEMS[0].corridor,
    merchant_tier: INVOICE_ITEMS[0].merchant_tier,
    customer_email: "aarav.mehta@example.in",
    card_last4: "4242",
  });

  const [services, setServices] = useState<ServiceStatus[]>(INITIAL_SERVICES);
  const [healthLoading, setHealthLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [latestTx, setLatestTx] = useState<TxRecord | null>(null);
  const [history, setHistory] = useState<TxRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const next = await checkAllServicesHealth();
      setServices(next);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => {
      void refreshHealth();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshHealth]);

  const appendResult = (rec: TxRecord) => {
    setLatestTx(rec);
    setHistory((prev) => [rec, ...prev].slice(0, 15));
  };

  const selectInvoice = (sku: string) => {
    const item = INVOICE_ITEMS.find((entry) => entry.sku === sku);
    if (!item) return;
    setSelectedSku(item.sku);
    setForm((prev) => ({
      ...prev,
      amount_inr: item.amount_inr,
      corridor: item.corridor,
      merchant_tier: item.merchant_tier,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.user_id.trim()) {
      setFormError("Customer account ID is required.");
      return;
    }
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Amount must be greater than ₹0.00.");
      return;
    }

    setSubmitting(true);
    try {
      const rec = await submitPayment({
        ...form,
        user_id: form.user_id.trim(),
        customer_email: form.customer_email.trim() || "user@example.in",
        card_last4: form.card_last4.trim() || "4242",
      });
      appendResult(rec);
      void refreshHealth();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatch = async () => {
    setFormError(null);
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Amount must be greater than ₹0.00.");
      return;
    }
    setBursting(true);
    try {
      const corridors: Corridor[] = ["upi_collect", "upi_qr", "imps", "card_3ds"];
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          submitPayment({
            ...form,
            user_id: randomUserId(),
            corridor: corridors[idx % corridors.length],
            customer_email: `customer.${Math.floor(1000 + Math.random() * 8999)}@example.in`,
          })
        )
      );
      setLatestTx(results[0]);
      setHistory((prev) => [...results.reverse(), ...prev].slice(0, 15));
      void refreshHealth();
    } finally {
      setBursting(false);
    }
  };

  const copyTxId = async (txId: string) => {
    try {
      await navigator.clipboard.writeText(txId);
      setCopiedId(txId);
      window.setTimeout(() => setCopiedId((cur) => (cur === txId ? null : cur)), 1800);
    } catch {
      // Clipboard may be restricted in headless contexts; ignore cleanly.
    }
  };

  const totalAuthorized = history
    .filter((r) => r.statusCode === 200)
    .reduce((acc, r) => acc + r.charged_inr, 0);
  const totalSettled = history
    .filter((r) => r.settled_inr !== null)
    .reduce((acc, r) => acc + (r.settled_inr ?? 0), 0);
  const varianceCount = history.filter(
    (r) => r.settled_inr !== null && Math.abs(r.charged_inr - r.settled_inr) > 0.01
  ).length;
  const failedCount = history.filter((r) => r.statusCode >= 400 || r.statusCode === 0).length;

  const latestVariance =
    latestTx !== null && latestTx.settled_inr !== null
      ? latestTx.settled_inr - latestTx.charged_inr
      : 0;
  const hasLatestVariance =
    latestTx !== null && latestTx.settled_inr !== null && Math.abs(latestVariance) > 0.01;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-[#0F172A]">
      {/* Top Cloud / Cluster Utility Strip (GCP/AWS Demo Bar Style) */}
      <div className="bg-[#0F172A] text-slate-300 border-b border-slate-800 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Cluster Health
            </span>
            {services.map((svc) => (
              <span key={svc.key} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    svc.up ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                <span className="text-slate-200">{svc.label}</span>
                <span className="text-slate-500">{svc.port}</span>
                {svc.meta ? <span className="text-slate-400">· {svc.meta}</span> : null}
              </span>
            ))}
            <button
              type="button"
              onClick={() => void refreshHealth()}
              disabled={healthLoading}
              aria-label="Refresh cluster status"
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${healthLoading ? "animate-spin" : ""}`} />
              <span>Sync</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="http://localhost:3000"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition"
            >
              Grafana Console <ExternalLink className="h-3 w-3" />
            </a>
            <span className="text-slate-700">|</span>
            <a
              href="http://localhost:12345"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition"
            >
              Alloy Pipeline <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Main White Brand Header */}
      <header className="bg-white border-b border-[#D0D7DE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md bg-[#1D4ED8] text-white flex items-center justify-center shadow-xs">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">KuberPay</h1>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-[#D0D7DE] bg-[#F6F8FA] text-[#475569]">
                  IN-PROD · INR
                </span>
              </div>
              <p className="text-xs text-[#64748B]">
                Merchant Checkout &amp; Double-Entry Settlement Clearing
              </p>
            </div>
          </div>

          {/* Crisp Session Reconciliation Strip */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 text-right">
            <div>
              <dt className="text-[11px] font-medium text-[#64748B] uppercase tracking-wide">
                Authorized
              </dt>
              <dd className="text-sm font-semibold tabular-nums text-[#0F172A]">
                {formatInr(totalAuthorized)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#64748B] uppercase tracking-wide">
                Settled
              </dt>
              <dd className="text-sm font-semibold tabular-nums text-[#0F172A]">
                {formatInr(totalSettled)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#64748B] uppercase tracking-wide">
                Variances
              </dt>
              <dd
                className={`text-sm font-semibold tabular-nums ${
                  varianceCount > 0 ? "text-[#B45309]" : "text-[#0F172A]"
                }`}
              >
                {varianceCount}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#64748B] uppercase tracking-wide">
                Declined / 5xx
              </dt>
              <dd
                className={`text-sm font-semibold tabular-nums ${
                  failedCount > 0 ? "text-[#B91C1C]" : "text-[#0F172A]"
                }`}
              >
                {failedCount}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Merchant Checkout Card (7 cols) */}
          <section className="lg:col-span-7 bg-white border border-[#D0D7DE] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0D7DE] bg-[#F8FAFC] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#1D4ED8]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Merchant Order Checkout
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#64748B]">
                <Lock className="h-3 w-3" /> POST /api/pay
              </span>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-5">
              {/* Step 1: Select Order / Invoice */}
              <div>
                <div className="text-xs font-semibold text-[#334155] mb-2">
                  1. Select Merchant Invoice
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {INVOICE_ITEMS.map((item) => {
                    const active = selectedSku === item.sku;
                    return (
                      <button
                        key={item.sku}
                        type="button"
                        onClick={() => selectInvoice(item.sku)}
                        className={`text-left p-3 rounded-md border transition ${
                          active
                            ? "border-[#2563EB] bg-blue-50/50 ring-1 ring-[#2563EB]"
                            : "border-[#D0D7DE] bg-white hover:border-slate-400"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-[#64748B]">{item.sku}</span>
                          <span className="text-xs font-semibold tabular-nums text-[#0F172A]">
                            {formatInr(item.amount_inr)}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-[#0F172A] mt-1">{item.title}</div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">{item.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Payment Rail Segmented Tiles */}
              <div>
                <div className="text-xs font-semibold text-[#334155] mb-2">
                  2. Payment Rail &amp; Settlement Method
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CORRIDOR_OPTIONS.map((opt) => {
                    const selected = form.corridor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, corridor: opt.id }))}
                        className={`p-2.5 rounded-md border text-left transition ${
                          selected
                            ? "border-[#2563EB] bg-blue-50/60 text-[#1E3A8A]"
                            : "border-[#D0D7DE] bg-[#F8FAFC] text-[#334155] hover:bg-white"
                        }`}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="text-[11px] text-[#64748B]">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Payer Details */}
              <div>
                <div className="text-xs font-semibold text-[#334155] mb-2">
                  3. Customer &amp; Billing Metadata
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="user-id"
                      className="block text-xs font-medium text-[#475569] mb-1"
                    >
                      Account ID
                    </label>
                    <div className="flex">
                      <input
                        id="user-id"
                        type="text"
                        value={form.user_id}
                        onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value }))}
                        className="w-full rounded-l-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, user_id: randomUserId() }))}
                        title="Generate random account ID"
                        className="px-2.5 rounded-r-md border border-l-0 border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] hover:bg-slate-100"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="amount-inr"
                      className="block text-xs font-medium text-[#475569] mb-1"
                    >
                      Charge Amount (INR)
                    </label>
                    <input
                      id="amount-inr"
                      type="number"
                      step="0.01"
                      min="1"
                      value={form.amount_inr}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, amount_inr: Number(e.target.value) }))
                      }
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="customer-email"
                      className="block text-xs font-medium text-[#475569] mb-1"
                    >
                      Customer Email
                    </label>
                    <input
                      id="customer-email"
                      type="email"
                      value={form.customer_email}
                      onChange={(e) => setForm((p) => ({ ...p, customer_email: e.target.value }))}
                      className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="merchant-tier"
                        className="block text-xs font-medium text-[#475569] mb-1"
                      >
                        Segment
                      </label>
                      <select
                        id="merchant-tier"
                        value={form.merchant_tier}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            merchant_tier: e.target.value as MerchantTier,
                          }))
                        }
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value="retail">Retail</option>
                        <option value="enterprise">Enterprise</option>
                        <option value="smb">SMB</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="card-last4"
                        className="block text-xs font-medium text-[#475569] mb-1"
                      >
                        Card Last 4
                      </label>
                      <input
                        id="card-last4"
                        type="text"
                        maxLength={4}
                        value={form.card_last4}
                        onChange={(e) => setForm((p) => ({ ...p, card_last4: e.target.value }))}
                        className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {formError ? (
                <div className="rounded-md bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#B91C1C]">
                  {formError}
                </div>
              ) : null}

              <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={submitting || bursting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium text-sm transition disabled:opacity-50"
                >
                  <span>
                    {submitting
                      ? "Processing Authorization..."
                      : `Authorize & Pay ${formatInr(
                          Number.isFinite(form.amount_inr) ? form.amount_inr : 0
                        )}`}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleBatch()}
                  disabled={submitting || bursting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D0D7DE] bg-[#F8FAFC] hover:bg-slate-100 text-[#334155] font-medium text-xs transition disabled:opacity-50"
                >
                  <Layers className="h-3.5 w-3.5 text-[#64748B]" />
                  {bursting ? "Running 5-Tx Batch..." : "Run 5-Tx Settlement Batch"}
                </button>
              </div>
            </form>
          </section>

          {/* Right: Clearing & Reconciliation Breakdown (5 cols) */}
          <section className="lg:col-span-5 bg-white border border-[#D0D7DE] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#D0D7DE] bg-[#F8FAFC] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#1D4ED8]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Clearing &amp; Ledger Receipt
                </h2>
              </div>
              {latestTx ? (
                <span
                  className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded border ${
                    latestTx.statusCode === 200
                      ? hasLatestVariance
                        ? "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]"
                        : "bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]"
                      : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                  }`}
                >
                  HTTP {latestTx.statusCode || "ERR"} · {latestTx.durationMs} ms
                </span>
              ) : null}
            </div>

            <div className="p-5 space-y-4">
              {/* Compact 3-Hop Path Indicator */}
              <div className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
                <div className="text-[11px] font-medium text-[#64748B] mb-1.5">
                  Service Clearing Path
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#0F172A] font-medium">1. Gateway</span>
                  <span className="text-slate-400">→</span>
                  <span
                    className={
                      latestTx?.statusCode === 502
                        ? "text-[#B91C1C] font-semibold"
                        : "text-[#0F172A] font-medium"
                    }
                  >
                    2. Fraud Check
                  </span>
                  <span className="text-slate-400">→</span>
                  <span
                    className={
                      hasLatestVariance
                        ? "text-[#B45309] font-semibold"
                        : "text-[#0F172A] font-medium"
                    }
                  >
                    3. Double-Entry Ledger
                  </span>
                </div>
              </div>

              {!latestTx ? (
                <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
                  <ShieldCheck className="h-7 w-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-[#334155]">Awaiting Transaction</p>
                  <p className="text-xs text-[#64748B] mt-1">
                    Authorize an invoice to inspect live authorization status, double-entry
                    settlement balance, and <code className="font-mono">tx_id</code> correlation.
                  </p>
                </div>
              ) : latestTx.errorDetail ? (
                <div className="rounded-md bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[#B91C1C] font-semibold text-sm">
                    <XCircle className="h-4 w-4" />
                    Authorization Declined
                  </div>
                  <p className="text-xs font-mono text-[#991B1B]">{latestTx.errorDetail}</p>
                  <p className="text-xs text-[#64748B]">
                    Attempted {formatInr(latestTx.charged_inr)} via{" "}
                    <span className="font-mono">{latestTx.corridor}</span>
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Reference Row */}
                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#64748B]">
                        Transaction Reference (tx_id)
                      </div>
                      <div className="text-sm font-mono font-semibold text-[#0F172A] mt-0.5">
                        {latestTx.txId}
                      </div>
                    </div>
                    {latestTx.txId ? (
                      <button
                        type="button"
                        onClick={() => void copyTxId(latestTx.txId!)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded border border-[#D0D7DE] bg-white hover:bg-slate-50 text-[#334155]"
                      >
                        {copiedId === latestTx.txId ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#15803D]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                            Copy
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>

                  {/* Financial Statement Rows */}
                  <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#E2E8F0] text-sm">
                    <div className="px-3.5 py-2.5 flex justify-between items-center">
                      <span className="text-[#475569]">Authorized Charge</span>
                      <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatInr(latestTx.charged_inr)}
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between items-center">
                      <span className="text-[#475569]">Ledger Settled</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          hasLatestVariance ? "text-[#B45309]" : "text-[#15803D]"
                        }`}
                      >
                        {latestTx.settled_inr !== null ? formatInr(latestTx.settled_inr) : "—"}
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between items-center bg-[#F8FAFC]">
                      <span className="text-xs font-medium text-[#64748B]">Clearing Delta</span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          hasLatestVariance ? "text-[#B45309]" : "text-[#15803D]"
                        }`}
                      >
                        {formatInr(latestVariance)}
                      </span>
                    </div>
                  </div>

                  {hasLatestVariance ? (
                    <div className="rounded-md bg-[#FFFBEB] border border-[#FDE68A] p-3 flex items-start gap-2.5 text-xs text-[#92400E]">
                      <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Settlement mismatch:</span> Gateway
                        returned <code className="font-mono">HTTP 200</code>, while Ledger posted{" "}
                        {formatInr(latestTx.settled_inr ?? 0)} against{" "}
                        {formatInr(latestTx.charged_inr)} charged. Correlate{" "}
                        <code className="font-mono">{latestTx.txId}</code> in Loki &amp; Tempo.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md bg-[#ECFDF5] border border-[#A7F3D0] p-3 flex items-center gap-2 text-xs text-[#166534]">
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                      Double-entry ledger balanced with zero INR discrepancy.
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Bottom: Double-Entry Clearing Ledger */}
        <section className="bg-white border border-[#D0D7DE] rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D0D7DE] bg-[#F8FAFC] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Clearing Ledger Journal ({history.length})
            </h2>
            {history.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  setLatestTx(null);
                }}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
              >
                Clear Journal
              </button>
            ) : null}
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-[#64748B] py-6 text-center px-4">
              Background <code className="font-mono">traffic-gen</code> continues simulating live
              production traffic. Interactive authorizations submitted from checkout appear in this
              clearing journal.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 font-medium">Time</th>
                    <th className="py-2.5 px-3 font-medium">Transaction ID</th>
                    <th className="py-2.5 px-3 font-medium">Account</th>
                    <th className="py-2.5 px-3 font-medium">Rail · Segment</th>
                    <th className="py-2.5 px-3 font-medium text-right">Charged</th>
                    <th className="py-2.5 px-3 font-medium text-right">Settled</th>
                    <th className="py-2.5 px-3 font-medium">Outcome</th>
                    <th className="py-2.5 pl-3 pr-5 font-medium text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {history.map((row) => {
                    const rowVariance =
                      row.settled_inr !== null &&
                      Math.abs(row.charged_inr - row.settled_inr) > 0.01;
                    return (
                      <tr key={row.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-[#64748B]">
                          {row.timestamp}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#0F172A]">
                          {row.txId ? (
                            <button
                              type="button"
                              onClick={() => void copyTxId(row.txId!)}
                              className="inline-flex items-center gap-1.5 hover:text-[#1D4ED8]"
                              title="Copy transaction reference"
                            >
                              {row.txId}
                              {copiedId === row.txId ? (
                                <Check className="h-3 w-3 text-[#15803D]" />
                              ) : (
                                <Copy className="h-3 w-3 text-slate-400" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#334155]">{row.user_id}</td>
                        <td className="py-2.5 px-3 text-[#334155]">
                          <span className="font-mono">{row.corridor}</span>
                          <span className="text-[#94A3B8]"> · </span>
                          <span className="capitalize">{row.merchant_tier}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#0F172A]">
                          {formatInr(row.charged_inr)}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums text-right ${
                            rowVariance
                              ? "text-[#B45309] font-semibold"
                              : row.settled_inr !== null
                                ? "text-[#15803D]"
                                : "text-slate-400"
                          }`}
                        >
                          {row.settled_inr !== null ? formatInr(row.settled_inr) : "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block font-mono text-[11px] px-2 py-0.5 rounded border ${
                              row.statusCode === 200
                                ? rowVariance
                                  ? "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]"
                                  : "bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]"
                                : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                            }`}
                          >
                            {row.statusCode === 200
                              ? rowVariance
                                ? "200 VARIANCE"
                                : "200 OK"
                              : `${row.statusCode || "ERR"} FAIL`}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 pr-5 font-mono tabular-nums text-right text-[#64748B]">
                          {row.durationMs} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
