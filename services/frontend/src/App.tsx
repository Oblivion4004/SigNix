import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  IndianRupee,
  RefreshCw,
  Send,
  ShieldCheck,
  Shuffle,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import {
  checkAllServicesHealth,
  Corridor,
  MerchantTier,
  PAYMENT_PRESETS,
  PayPayload,
  ServiceStatus,
  submitPayment,
  TxRecord,
} from "./api";

const INITIAL_SERVICES: ServiceStatus[] = [
  { key: "gateway", label: "Payment Gateway", up: false },
  { key: "ledger", label: "Ledger Service", up: false },
  { key: "fraud", label: "Fraud Check", up: false },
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
  const [form, setForm] = useState<PayPayload>({
    user_id: "usr_10420",
    amount_inr: 1250,
    corridor: "upi_collect",
    merchant_tier: "retail",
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.user_id.trim()) {
      setFormError("User ID is required.");
      return;
    }
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Amount (INR) must be greater than zero.");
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

  const handleBurst = async () => {
    setFormError(null);
    if (!Number.isFinite(form.amount_inr) || form.amount_inr <= 0) {
      setFormError("Amount (INR) must be greater than zero.");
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
      // Clipboard API may be restricted on non-HTTPS origins; ignore gracefully.
    }
  };

  const hasVariance =
    latestTx !== null &&
    latestTx.settled_inr !== null &&
    Math.abs(latestTx.charged_inr - latestTx.settled_inr) > 0.01;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-white flex items-center gap-2">
                PayPulse IN
                <span className="text-[11px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  Merchant Checkout
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Fintech Payment &amp; Double-Entry Settlement Simulator
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {services.map((svc) => (
              <span
                key={svc.key}
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
                  svc.up
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${svc.up ? "bg-emerald-400" : "bg-rose-400"}`}
                />
                {svc.label}
                {svc.meta ? <span className="text-slate-400">({svc.meta})</span> : null}
              </span>
            ))}

            <button
              type="button"
              onClick={() => void refreshHealth()}
              disabled={healthLoading}
              aria-label="Refresh service health"
              className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:border-slate-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? "animate-spin" : ""}`} />
            </button>

            <a
              href="http://localhost:3000"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              Grafana <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a
              href="http://localhost:12345"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              Alloy UI <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Merchant Checkout Form */}
          <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-emerald-400" />
                  Initiate Payment Transaction
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Routes through Payment Gateway → Fraud Check → Ledger Service
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-400 bg-slate-950 px-2 py-1 rounded border border-slate-800">
                POST /api/pay
              </span>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
              {PAYMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, ...preset.payload }))}
                  className="text-left p-2.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-emerald-500/40 hover:bg-slate-900 transition"
                >
                  <div className="text-xs font-medium text-slate-200">{preset.label}</div>
                  <div className="text-xs font-semibold text-emerald-400 mt-0.5">
                    {preset.badge}
                  </div>
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="user-id"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Customer User ID
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="user-id"
                      type="text"
                      value={form.user_id}
                      onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value }))}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, user_id: randomUserId() }))}
                      title="Generate random user_id"
                      className="px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-white"
                    >
                      <Shuffle className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="amount-inr"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Amount (INR)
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
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="corridor"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Payment Corridor
                  </label>
                  <select
                    id="corridor"
                    value={form.corridor}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, corridor: e.target.value as Corridor }))
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="upi_collect">UPI Collect</option>
                    <option value="upi_qr">UPI QR</option>
                    <option value="imps">IMPS Bank Transfer</option>
                    <option value="card_3ds">Card 3DS</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="merchant-tier"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Merchant Tier
                  </label>
                  <select
                    id="merchant-tier"
                    value={form.merchant_tier}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, merchant_tier: e.target.value as MerchantTier }))
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="retail">Retail</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="smb">SMB</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="customer-email"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Customer Email (PII Telemetry Test)
                  </label>
                  <input
                    id="customer-email"
                    type="email"
                    value={form.customer_email}
                    onChange={(e) => setForm((p) => ({ ...p, customer_email: e.target.value }))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="card-last4"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Card Last 4
                  </label>
                  <input
                    id="card-last4"
                    type="text"
                    maxLength={4}
                    value={form.card_last4}
                    onChange={(e) => setForm((p) => ({ ...p, card_last4: e.target.value }))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {formError ? (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                  {formError}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting || bursting}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {submitting
                    ? "Authorizing..."
                    : `Pay ${formatInr(Number.isFinite(form.amount_inr) ? form.amount_inr : 0)}`}
                </button>

                <button
                  type="button"
                  onClick={() => void handleBurst()}
                  disabled={submitting || bursting}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-medium text-sm transition disabled:opacity-50"
                >
                  <Zap className="h-4 w-4 text-amber-400" />
                  {bursting ? "Sending 5x..." : "Send 5x Mini Burst"}
                </button>
              </div>
            </form>
          </section>

          {/* Right: Settlement & Variance Inspector */}
          <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Latest Settlement Receipt
                </h2>
                {latestTx ? (
                  <span
                    className={`text-xs font-mono px-2 py-0.5 rounded-full border ${
                      latestTx.statusCode === 200
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    HTTP {latestTx.statusCode || "ERR"} · {latestTx.durationMs} ms
                  </span>
                ) : null}
              </div>

              {!latestTx ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center">
                  <Activity className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm text-slate-300 font-medium">No payment triggered yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Submit a transaction to inspect authorization status, ledger settlement, and
                    copyable <code className="text-slate-300">tx_id</code>.
                  </p>
                </div>
              ) : latestTx.errorDetail ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-rose-300 font-semibold text-sm">
                    <XCircle className="h-5 w-5" />
                    Transaction Failed
                  </div>
                  <p className="text-xs text-rose-200 font-mono">{latestTx.errorDetail}</p>
                  <div className="text-xs text-slate-400 pt-1">
                    Attempted {formatInr(latestTx.charged_inr)} via{" "}
                    <span className="font-mono text-slate-200">{latestTx.corridor}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">
                        Transaction ID (Loki / Tempo Lookup)
                      </div>
                      <div className="text-sm font-mono font-semibold text-white mt-0.5">
                        {latestTx.txId}
                      </div>
                    </div>
                    {latestTx.txId ? (
                      <button
                        type="button"
                        onClick={() => void copyTxId(latestTx.txId!)}
                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                      >
                        {copiedId === latestTx.txId ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5">
                      <div className="text-xs text-slate-400">Charged Amount</div>
                      <div className="text-lg font-bold text-white mt-0.5">
                        {formatInr(latestTx.charged_inr)}
                      </div>
                    </div>
                    <div
                      className={`rounded-xl border p-3.5 ${
                        hasVariance
                          ? "bg-amber-500/10 border-amber-500/40"
                          : "bg-emerald-500/5 border-emerald-500/30"
                      }`}
                    >
                      <div className="text-xs text-slate-400">Ledger Settled</div>
                      <div
                        className={`text-lg font-bold mt-0.5 ${
                          hasVariance ? "text-amber-300" : "text-emerald-300"
                        }`}
                      >
                        {latestTx.settled_inr !== null ? formatInr(latestTx.settled_inr) : "—"}
                      </div>
                    </div>
                  </div>

                  {hasVariance ? (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 flex items-start gap-2.5 text-xs text-amber-200">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Settlement variance detected:</span> Gateway
                        returned <code className="font-mono">HTTP 200</code>, but Ledger recorded{" "}
                        {formatInr(latestTx.settled_inr ?? 0)} instead of{" "}
                        {formatInr(latestTx.charged_inr)}. Inspect Loki &amp; Tempo for{" "}
                        <code className="font-mono">{latestTx.txId}</code>.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center gap-2 text-xs text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      Double-entry ledger settled cleanly with zero INR discrepancy.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 text-[11px] text-slate-400 flex flex-wrap justify-between gap-2">
              <span>Telemetry routed via Grafana Alloy (:4317 / :12345)</span>
              <span>Session-only local console</span>
            </div>
          </section>
        </div>

        {/* Bottom: Session Transaction Log */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white">
              Recent Interactive Transactions ({history.length})
            </h2>
            {history.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  setLatestTx(null);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Log
              </button>
            ) : null}
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Background <code>traffic-gen</code> continues generating baseline load; transactions you
              submit here appear below for quick <code>tx_id</code> inspection.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 pr-3 font-medium">Transaction ID</th>
                    <th className="py-2 pr-3 font-medium">User</th>
                    <th className="py-2 pr-3 font-medium">Corridor / Tier</th>
                    <th className="py-2 pr-3 font-medium">Charged</th>
                    <th className="py-2 pr-3 font-medium">Settled</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {history.map((row) => {
                    const rowVariance =
                      row.settled_inr !== null &&
                      Math.abs(row.charged_inr - row.settled_inr) > 0.01;
                    return (
                      <tr key={row.id} className="hover:bg-slate-800/40">
                        <td className="py-2.5 pr-3 font-mono text-slate-400">{row.timestamp}</td>
                        <td className="py-2.5 pr-3 font-mono text-slate-200">
                          {row.txId ? (
                            <button
                              type="button"
                              onClick={() => void copyTxId(row.txId!)}
                              className="inline-flex items-center gap-1 hover:text-emerald-300"
                              title="Copy tx_id"
                            >
                              {row.txId}
                              {copiedId === row.txId ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3 text-slate-500" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-300">{row.user_id}</td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          {row.corridor} · <span className="text-slate-400">{row.merchant_tier}</span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-200">
                          {formatInr(row.charged_inr)}
                        </td>
                        <td
                          className={`py-2.5 pr-3 font-mono ${
                            rowVariance
                              ? "text-amber-300 font-semibold"
                              : row.settled_inr !== null
                                ? "text-emerald-300"
                                : "text-slate-500"
                          }`}
                        >
                          {row.settled_inr !== null ? formatInr(row.settled_inr) : "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-block font-mono px-1.5 py-0.5 rounded text-[11px] ${
                              row.statusCode === 200
                                ? rowVariance
                                  ? "bg-amber-500/15 text-amber-300"
                                  : "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {row.statusCode || "ERR"}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono text-slate-400 text-right">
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
