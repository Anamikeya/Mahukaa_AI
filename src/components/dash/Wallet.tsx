"use client";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, message, rupees } from "../client";
import { payOrder, type Order } from "../pay";
import { Alert } from "../ui";

export function WalletActions({ amounts, gst, pack, balance, mock, email }: { amounts: number[]; gst: number; pack: { tryons: number; price: number }; balance: number; mock: boolean; email: string }) {
  const router = useRouter(), [busy, setBusy] = useState(""), [error, setError] = useState(""), [note, setNote] = useState("");
  const done = (text: string) => { setNote(text); setBusy(""); router.refresh(); };
  async function add(amount: number) {
    setBusy(`add${amount}`); setError(""); setNote("");
    try {
      const paid = await payOrder(await api<Order>("/api/brand/wallet", { json: { action: "add", amount } }), { description: "Wallet", email }, (p) => api("/api/brand/wallet", { json: { action: "verify", ...p } }));
      if (paid) done(`${rupees(amount)} added.`); else setBusy("");
    } catch (x) { setError(message(x)); setBusy(""); }
  }
  async function buy() {
    if (!confirm(`Buy ${pack.tryons} extra try-ons for ${rupees(pack.price)} from your wallet?`)) return;
    setBusy("pack"); setError(""); setNote("");
    try { await api("/api/brand/wallet", { json: { action: "tryons" } }); done(`${pack.tryons} try-ons added.`); } catch (x) { setError(message(x)); setBusy(""); }
  }
  return (
    <section className="grid gap-5 rounded-2xl bg-white p-6 md:grid-cols-2">
      {!mock && <Script src="https://checkout.razorpay.com/v1/checkout.js" />}
      <div><h2 className="text-2xl">Add money</h2><p className="mb-3 text-muted">{mock ? "Test mode: money is added without charging anyone." : `GST of ${Math.round(gst * 100)}% is added at payment.`}</p><div className="flex flex-wrap gap-2">{amounts.map((a) => <button key={a} className="btn" disabled={!!busy} onClick={() => add(a)}>{busy === `add${a}` ? "Opening…" : rupees(a)}</button>)}</div></div>
      <div><h2 className="text-2xl">Extra try-ons</h2><p className="mb-3 text-muted">{pack.tryons} try-ons for {rupees(pack.price)}, so try-on never pauses when a busy month uses up your plan.</p><button className="btn btn-quiet" disabled={!!busy || balance < pack.price} onClick={buy}>{busy === "pack" ? "Adding…" : balance < pack.price ? "Add money first" : `Buy ${pack.tryons} try-ons`}</button></div>
      <div className="md:col-span-2"><Alert>{error}</Alert><p role="status" className="text-[#1d6b34]">{note}</p></div>
    </section>
  );
}
