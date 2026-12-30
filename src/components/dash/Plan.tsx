"use client";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, message, rupees } from "../client";
import { payOrder, type Order } from "../pay";
import { Alert } from "../ui";

type Row = { id: string; name: string; price: number; tryons: number; clothes: number };
type Checkout = new (o: object) => { open: () => void };
export function PlanPicker({ plans, current, canCancel, month, mock, email }: { plans: Row[]; current: string | null; canCancel: boolean; month: string | null; mock: boolean; email: string }) {
  const router = useRouter(), [busy, setBusy] = useState(""), [error, setError] = useState("");
  async function choose(plan: string) {
    setBusy(plan); setError("");
    try {
      const r = await api<{ mode: "mock" } | { mode: "razorpay"; key: string; subscriptionId: string }>("/api/brand/billing", { json: { action: "subscribe", plan } });
      if (r.mode === "mock") { router.refresh(); setBusy(""); return; }
      const Razorpay = (window as unknown as { Razorpay?: Checkout }).Razorpay;
      if (!Razorpay) throw new Error("not loaded");
      new Razorpay({ key: r.key, subscription_id: r.subscriptionId, name: "Mahukaa AI", prefill: { email }, theme: { color: "#660000" }, modal: { ondismiss: () => setBusy("") },
        handler: async (p: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => {
          try { await api("/api/brand/billing", { json: { action: "verify", payment: p.razorpay_payment_id, subscription: p.razorpay_subscription_id, signature: p.razorpay_signature } }); router.refresh(); } catch (x) { setError(message(x)); }
          setBusy("");
        } }).open();
    } catch (x) { setError(message(x)); setBusy(""); }
  }
  async function once(plan: string, name: string) {
    if (month && month !== plan && !confirm(`${name} starts today and replaces the days left on your current plan. Continue?`)) return;
    setBusy(`${plan}1`); setError("");
    try {
      await payOrder(await api<Order>("/api/brand/billing", { json: { action: "month", plan } }), { description: `${name}, one month`, email }, (p) => api("/api/brand/billing", { json: { action: "paid", ...p } }));
      router.refresh();
    } catch (x) { setError(message(x)); }
    setBusy("");
  }
  return (
    <>
      {!mock && <Script src="https://checkout.razorpay.com/v1/checkout.js" />}
      {mock && <p className="rounded-xl bg-blush p-3">Test mode: choosing a plan turns it on without charging anyone.</p>}
      <Alert>{error}</Alert>
      <ul className="grid gap-4 md:grid-cols-3">{plans.map((p) => <li key={p.id} className={`grid gap-3 rounded-2xl bg-white p-6 ${current === p.id ? "ring-2 ring-brand" : ""}`}><h2 className="text-2xl">{p.name}</h2><p><span className="display text-4xl">{rupees(p.price)}</span> a month</p><p className="text-muted">{p.tryons.toLocaleString("en-IN")} try-ons a month<br />Up to {p.clothes.toLocaleString("en-IN")} clothes</p><div className="mt-auto grid gap-2"><button className="btn" disabled={!!busy || current === p.id} onClick={() => choose(p.id)}>{current === p.id ? "Your plan" : busy === p.id ? "Opening…" : `Choose ${p.name}`}</button>{!canCancel && <button className="btn btn-quiet" disabled={!!busy} onClick={() => once(p.id, p.name)}>{busy === `${p.id}1` ? "Opening…" : month === p.id ? "Pay for another month" : "Pay for 1 month"}</button>}</div></li>)}</ul>
      <p className="text-muted">Choose a plan to renew automatically, or pay for 1 month (30 days) with no renewal. Prices do not include GST. AI edits shoppers make to a look count as try-ons.</p>
      {canCancel && <button className="min-h-11 justify-self-start text-muted underline" onClick={async () => { if (!confirm("Cancel your plan? It keeps working until the end of the period you have paid for.")) return; try { await api("/api/brand/billing", { json: { action: "cancel" } }); router.refresh(); } catch (x) { setError(message(x)); } }}>Cancel plan</button>}
    </>
  );
}
