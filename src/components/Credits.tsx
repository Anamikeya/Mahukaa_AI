"use client";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, message, rupees } from "./client";
import { payOrder, type Order } from "./pay";
import { Alert } from "./ui";

export function CreditPacks({ packs, mock, email }: { packs: { tryons: number; price: number }[]; mock: boolean; email: string }) {
  const router = useRouter(), [busy, setBusy] = useState(0), [error, setError] = useState(""), [note, setNote] = useState("");
  async function buy(tryons: number) {
    setBusy(tryons); setError(""); setNote("");
    try {
      if (await payOrder(await api<Order>("/api/credits", { json: { action: "buy", tryons } }), { description: `${tryons} try-ons`, email }, (p) => api("/api/credits", { json: { action: "verify", ...p } }))) { setNote(`${tryons} try-ons added.`); router.refresh(); }
    } catch (x) { setError(message(x)); }
    setBusy(0);
  }
  return (
    <>
      {!mock && <Script src="https://checkout.razorpay.com/v1/checkout.js" />}
      {mock && <p className="rounded-2xl bg-blush p-3">Test mode: try-ons are added without charging anyone.</p>}
      <ul className="grid gap-4 sm:grid-cols-3">{packs.map((p) => <li key={p.tryons} className="card grid gap-3 !rounded-[2rem] p-6"><h2 className="text-2xl">{p.tryons} try-ons</h2><p className="display text-4xl">{rupees(p.price)}</p><button className="btn mt-auto" disabled={!!busy} aria-label={`Buy ${p.tryons} try-ons for ${rupees(p.price)}`} onClick={() => buy(p.tryons)}>{busy === p.tryons ? "Opening…" : "Buy"}</button></li>)}</ul>
      <Alert>{error}</Alert><p role="status" className="text-[#1d6b34]">{note}</p>
    </>
  );
}
