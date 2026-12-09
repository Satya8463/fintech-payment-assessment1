"use client";

import { useCallback, useEffect, useState } from "react";

type Provider = "razorpay" | "stripe";
type Status = "PENDING" | "SUCCESS" | "FAILED";

interface PaymentOrder {
  id: string;
  amountInPaise: number;
  feePaise: number;
  provider: Provider;
  status: Status;
}

interface SettlementSummary {
  totalGrossPaise: number;
  totalFeePaise: number;
  netSettlementPaise: number;
  failedTransactionIds: string[];
}

interface PaymentsResponse {
  transactions: PaymentOrder[];
  settlementSummary: SettlementSummary;
}

function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR"
  }).format(paise / 100);
}

function amountToPaise(amount: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) return null;

  const rupees = Number(match[1]);
  const paise = Number((match[2] ?? "").padEnd(2, "0"));
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

async function responseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return `Request failed with status ${response.status}`;
}

export default function CheckoutSimulator() {
  const [amount, setAmount] = useState("");
  const [provider, setProvider] = useState<Provider>("razorpay");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [payments, setPayments] = useState<PaymentOrder[]>([]);
  const [summary, setSummary] = useState<SettlementSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [simulatingOrderId, setSimulatingOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  const refreshPayments = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/payments", { cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response));
      const data: PaymentsResponse = await response.json();
      setPayments(data.transactions);
      setSummary(data.settlementSummary);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load payments");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshPayments();
  }, [refreshPayments]);

  async function createPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountInPaise = amountToPaise(amount);
    if (amountInPaise === null) {
      setError("Enter a valid amount greater than ₹0 with up to 2 decimal places.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amountInPaise, provider, idempotencyKey })
      });
      if (!response.ok) throw new Error(await responseError(response));
      setAmount("");
      setIdempotencyKey(crypto.randomUUID());
      await refreshPayments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create payment");
    } finally {
      setLoading(false);
    }
  }

  async function simulateSuccess(orderId: string) {
    setSimulatingOrderId(orderId);
    setError(null);
    try {
      const response = await fetch("/api/simulate-success", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      if (!response.ok) throw new Error(await responseError(response));
      await refreshPayments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not simulate payment success");
    } finally {
      setSimulatingOrderId(null);
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Payflow home">
          <span className="brand-mark">P</span>
          <span>payflow</span>
        </a>
        <span className="environment"><span className="live-dot" /> Sandbox environment</span>
      </header>

      <section className="intro">
        <p className="eyebrow">PAYMENTS OVERVIEW</p>
        <h1>Checkout & settlement</h1>
        <p className="subtitle">Create a test payment and track its settlement in real time.</p>
      </section>

      {error && <div className="alert" role="alert">{error}</div>}

      <section className="summary-grid" aria-label="Settlement summary">
        <article className="summary-card">
          <span className="summary-label">Successful volume</span>
          <strong>{formatRupees(summary?.totalGrossPaise ?? 0)}</strong>
          <span className="summary-caption">Gross processed</span>
        </article>
        <article className="summary-card">
          <span className="summary-label">Gateway fees</span>
          <strong>{formatRupees(summary?.totalFeePaise ?? 0)}</strong>
          <span className="summary-caption">Fees on successful payments</span>
        </article>
        <article className="summary-card summary-card-accent">
          <span className="summary-label">Net settlement</span>
          <strong>{formatRupees(summary?.netSettlementPaise ?? 0)}</strong>
          <span className="summary-caption">After gateway fees</span>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel checkout-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">NEW PAYMENT</p>
              <h2>Checkout simulator</h2>
            </div>
            <span className="step-badge">01</span>
          </div>
          <form onSubmit={createPayment} className="checkout-form">
            <label htmlFor="amount">Amount (₹)</label>
            <div className="input-wrap amount-wrap">
              <span aria-hidden="true">₹</span>
              <input
                id="amount"
                inputMode="decimal"
                placeholder="1,000.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>

            <label htmlFor="provider">Payment provider</label>
            <select id="provider" value={provider} onChange={(event) => setProvider(event.target.value as Provider)}>
              <option value="razorpay">Razorpay · 2%</option>
              <option value="stripe">Stripe · 2.9% + ₹3</option>
            </select>

            <label htmlFor="idempotency">Idempotency key</label>
            <input id="idempotency" value={idempotencyKey || "Generating key…"} readOnly />
            <p className="field-note">Prevents duplicate orders if you retry this request.</p>

            <button className="primary-button" type="submit" disabled={loading || !idempotencyKey}>
              {loading ? <><span className="spinner" /> Creating payment…</> : "Create payment"}
              {!loading && <span aria-hidden="true">↗</span>}
            </button>
          </form>
          <div className="secure-note"><span aria-hidden="true">⌑</span> Webhook secrets stay on the server</div>
        </article>

        <article className="panel transactions-panel">
          <div className="panel-heading transactions-heading">
            <div>
              <p className="eyebrow">ACTIVITY</p>
              <h2>Transactions <span className="count-badge">{payments.length}</span></h2>
            </div>
            <button className="text-button" onClick={() => void refreshPayments()} disabled={refreshing}>
              {refreshing ? "Refreshing…" : "↻ Refresh"}
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th>Transaction</th><th>Provider</th><th>Amount</th><th>Fee</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td><span className="transaction-id">{payment.id.slice(0, 8)}</span></td>
                    <td><span className={`provider-icon ${payment.provider}`}>{payment.provider === "stripe" ? "S" : "R"}</span>{payment.provider}</td>
                    <td>{formatRupees(payment.amountInPaise)}</td>
                    <td>{formatRupees(payment.feePaise)}</td>
                    <td><span className={`status status-${payment.status.toLowerCase()}`}>{payment.status.toLowerCase()}</span></td>
                    <td>
                      {payment.status === "PENDING" && (
                        <button
                          className="simulate-button"
                          onClick={() => void simulateSuccess(payment.id)}
                          disabled={simulatingOrderId !== null}
                        >
                          {simulatingOrderId === payment.id ? "Updating…" : "Simulate success"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr><td className="empty-state" colSpan={6}>{refreshing ? "Loading transactions…" : "No transactions yet. Create a payment to get started."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="table-footnote">In-memory sandbox data · resets when the API restarts</p>
        </article>
      </section>
      <footer>PAYFLOW SANDBOX <span>·</span> Money handled in integer paise</footer>
    </main>
  );
}
