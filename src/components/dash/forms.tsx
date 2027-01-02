"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SizeRow } from "@/lib/size";
import { Shell } from "../AuthPage";
import { api, message } from "../client";
import { Alert, Dialog } from "../ui";

export function StartBrand({ days, tryons, founding }: { days: number; tryons: number; founding: boolean }) {
  const router = useRouter(), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return (
    <Shell><form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setError(""); try { await api("/api/brand", { json: { name: f.get("name"), website: f.get("website") || null, whatsapp: f.get("whatsapp") || null } }); router.push("/dashboard/clothes"); } catch (x) { setError(message(x)); setBusy(false); } }}>
      <h1 className="text-3xl">Set up your brand</h1><p className="text-muted">{founding && "You are one of our founding brands. "}Free for {days} days, with {tryons} try-ons. No card needed.</p>
      <label className="field">Brand name<input name="name" className="input" required maxLength={80} /></label>
      <label className="field">Your website, if you have one<input name="website" type="url" className="input" placeholder="https://" /></label>
      <label className="field">WhatsApp number for orders<input name="whatsapp" type="tel" inputMode="tel" className="input" placeholder="98765 43210" autoComplete="tel" /><span className="text-[.95rem] font-normal text-muted">No website? Shoppers press Buy and message you here. Give at least one of the two.</span></label>
      <Alert>{error}</Alert><button className="btn" disabled={busy}>Start free trial</button>
    </form></Shell>
  );
}

export function Settings({ brand }: { brand: { name: string; website: string; whatsapp: string; about: string; inWardrobe: boolean; sizeChart: SizeRow[] } }) {
  const router = useRouter(), [rows, setRows] = useState(brand.sizeChart), [note, setNote] = useState(""), [error, setError] = useState("");
  const set = (i: number, k: keyof SizeRow, v: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: k === "size" ? v : Number(v) } : r)));
  return (
    <form className="grid max-w-2xl gap-6" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); setNote(""); setError("");
      try { await api("/api/brand", { method: "PATCH", json: { name: f.get("name"), website: f.get("website") || null, whatsapp: f.get("whatsapp") || null, about: f.get("about") || null, inWardrobe: f.get("wardrobe") === "on", sizeChart: rows } }); setNote("Saved"); router.refresh(); } catch (x) { setError(message(x)); }
    }}>
      <h1 className="text-3xl">Settings</h1>
      <section className="grid gap-4 rounded-2xl bg-white p-5">
        <label className="field">Brand name<input name="name" className="input" defaultValue={brand.name} required /></label>
        <label className="field">About your shop<input name="about" className="input" defaultValue={brand.about} maxLength={200} placeholder="Handmade festive wear from Jaipur" /></label>
        <label className="field">Website<input name="website" type="url" className="input" defaultValue={brand.website} placeholder="https://" /></label>
        <label className="field">WhatsApp number for orders<input name="whatsapp" type="tel" inputMode="tel" className="input" defaultValue={brand.whatsapp && `+${brand.whatsapp}`} placeholder="98765 43210" /><span className="text-[.95rem] font-normal text-muted">Used when a piece has no link to buy: shoppers press Buy and message you with the order. They will see this number.</span></label>
        <label className="flex items-center gap-3"><input name="wardrobe" type="checkbox" defaultChecked={brand.inWardrobe} className="h-5 w-5 accent-[#660000]" />Show my clothes in the public wardrobe</label>
      </section>
      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-2xl">Size chart</h2><p className="mb-4 text-muted">Body measurements each size is made for, in inches. Used to suggest sizes to shoppers. Check these match your clothes.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-96 text-left"><thead><tr>{["Size", "Bust", "Waist", "Hip", ""].map((h) => <th key={h} className="pb-1 font-medium">{h || <span className="sr-only">Remove</span>}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{(["size", "bust", "waist", "hip"] as const).map((k) => <td key={k} className="py-1 pr-2"><input className="input" aria-label={`${k}, row ${i + 1}`} value={r[k] || ""} type={k === "size" ? "text" : "number"} step="any" required onChange={(e) => set(i, k, e.target.value)} /></td>)}<td><button type="button" className="min-h-11 px-2 text-muted underline" aria-label={`Remove size ${r.size}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</button></td></tr>)}</tbody></table></div>
        <button type="button" className="btn btn-quiet mt-3" onClick={() => setRows([...rows, { size: "", bust: 0, waist: 0, hip: 0 }])}>Add a size</button>
      </section>
      <Alert>{error}</Alert><div className="flex items-center gap-4"><button className="btn">Save</button><span role="status">{note}</span></div>
    </form>
  );
}

export type KeyRow = { id: number; kind: string; display: string; used: string };
const Copy = ({ text }: { text: string }) => { const [ok, setOk] = useState(false); return <button type="button" className="btn btn-quiet shrink-0" onClick={async () => { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}>{ok ? "Copied" : "Copy"}</button>; };

export function Install({ origin, publicKey, domains, keys, sample }: { origin: string; publicKey: string | null; domains: string[]; keys: KeyRow[]; sample: string }) {
  const router = useRouter(), [text, setText] = useState(domains.join("\n")), [note, setNote] = useState(""), [error, setError] = useState(""), [fresh, setFresh] = useState("");
  const run = (f: () => Promise<unknown>) => async () => { setError(""); setNote(""); try { await f(); router.refresh(); } catch (x) { setError(message(x)); } };
  const tag = `<script src="${origin}/widget.js" data-key="${publicKey ?? "YOUR-PUBLIC-KEY"}" defer></script>`, button = `<button data-mahukaa-tryon="${sample}">Try it on</button>`;
  return (
    <div className="grid gap-6">
      <div><h1 className="text-3xl">Put Try on on your site</h1><p className="text-muted">Three steps. Works on Shopify, WooCommerce, Wix or any site where you can add code.</p></div>
      <Alert>{error}</Alert>
      <section className="grid gap-3 rounded-2xl bg-white p-5">
        <h2 className="text-2xl">1. List your site</h2><p className="text-muted">Try on only opens on these addresses. One per line, like shop.example.com</p>
        <textarea className="input min-h-24" aria-label="Your site addresses" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex items-center gap-4"><button className="btn" onClick={run(async () => { await api("/api/brand", { method: "PATCH", json: { domains: text.split(/[\s,]+/).map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter(Boolean) } }); setNote("Saved"); })}>Save</button><span role="status">{note}</span></div>
      </section>
      <section className="grid gap-3 rounded-2xl bg-white p-5">
        <h2 className="text-2xl">2. Add this once, on every page</h2>
        <div className="flex items-start gap-3"><code className="code min-w-0 flex-1">{tag}</code><Copy text={tag} /></div>
        {!publicKey && <button className="btn justify-self-start" onClick={run(() => api("/api/brand/keys", { json: { kind: "public" } }))}>Create a public key</button>}
      </section>
      <section className="grid gap-3 rounded-2xl bg-white p-5">
        <h2 className="text-2xl">3. Add a button to each product</h2><p className="text-muted">Use the product’s code from your Clothes page.</p>
        <div className="flex items-start gap-3"><code className="code min-w-0 flex-1">{button}</code><Copy text={button} /></div>
      </section>
      <section className="grid gap-3 rounded-2xl bg-white p-5">
        <h2 className="text-2xl">API keys</h2><p className="text-muted">For your developers. Secret keys can add clothes and use your try-ons, so keep them on your server. <a href="/docs" className="link">Developer guide</a></p>
        <ul className="divide-y divide-line">{keys.map((k) => <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0"><code className="break-all text-[.95rem]">{k.display}</code><span className="block text-[.95rem] text-muted">{k.kind === "secret" ? "Secret" : "Public"} · {k.used}</span></span>
          <button className="min-h-11 text-muted underline" onClick={run(async () => { if (confirm("Delete this key? Anything using it stops working at once.")) await api("/api/brand/keys", { method: "DELETE", json: { id: k.id } }); })}>Delete</button></li>)}</ul>
        <button className="btn btn-quiet justify-self-start" onClick={run(async () => setFresh((await api<{ key: string }>("/api/brand/keys", { json: { kind: "secret" } })).key))}>Create a secret key</button>
      </section>
      <Dialog open={!!fresh} onClose={() => setFresh("")} label="Your new secret key"><h2 className="text-2xl">Your new secret key</h2><p className="my-3">Copy it now. For safety, we cannot show it again.</p><code className="code mb-3 !whitespace-normal break-all">{fresh}</code><Copy text={fresh} /></Dialog>
    </div>
  );
}
