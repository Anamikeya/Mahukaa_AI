"use client";
import { KIND } from "@/lib/kinds";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseCsv } from "@/lib/csv";
import { api, message, PHOTO_TYPES, rupees, shrink } from "../client";
import { Alert, Dialog } from "../ui";

export type Item = { id: string; sku: string | null; title: string; category: string; tags: string[]; price: number | null; product_url: string | null; image_url: string; status: string; featured_until: string | null };
const KINDS = Object.entries(KIND);

export function Clothes({ items, total, max, page, pages, feature, unseen }: { items: Item[]; total: number; max: number; page: number; pages: number; feature: { days: number; price: number }; /** Why shoppers cannot see this shop, or empty when they can. */ unseen: string }) {
  const router = useRouter(), [edit, setEdit] = useState<Item | "new" | null>(null), [csv, setCsv] = useState(false), [error, setError] = useState(""), [promo, setPromo] = useState<Item | null>(null);
  const run = async (f: () => Promise<unknown>) => { setError(""); try { await f(); router.refresh(); } catch (x) { setError(message(x)); } };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl">Clothes</h1><p className="text-muted">{total} of {max} in your plan</p></div><div className="flex gap-2"><button className="btn btn-quiet" onClick={() => setCsv(true)}>Import a list</button><button className="btn" onClick={() => setEdit("new")}>Add clothes</button></div></div>
      <Alert>{error}</Alert>
      {!items.length ? <div className="rounded-2xl bg-white p-10 text-center"><h2 className="text-2xl">Hang your first piece</h2><p className="mx-auto mt-2 max-w-md text-muted">Add a clear photo that shows the whole outfit, dupatta included. The AI can only copy what the photo shows.</p></div> : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{items.map((g) => (
          <li key={g.id} className="overflow-hidden rounded-xl bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.image_url} alt="" loading="lazy" className={`aspect-[3/4] w-full object-cover object-top ${g.status === "hidden" ? "opacity-40" : ""}`} />
            <div className="p-3"><p className="line-clamp-2 font-medium leading-tight">{g.title}</p><p className="truncate text-[.95rem] text-muted">{g.sku}{g.price != null && ` · ${rupees(g.price)}`}{g.status === "hidden" && " · Hidden"}</p>{g.status === "active" && <p className={`text-[.95rem] font-medium ${unseen ? "text-[#8c1410]" : "text-[#1d6b3a]"}`}>{unseen || "In the wardrobe"}</p>}{g.featured_until && <p className="text-[.95rem] font-medium text-brand">Featured until {new Date(g.featured_until).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>}
              <div className="mt-1 flex flex-wrap gap-x-3 text-[.95rem]"><button className="link min-h-9" onClick={() => setEdit(g)}>Edit</button>{g.status === "active" && <><button className="link min-h-9" onClick={() => setPromo(g)}>Promote</button>{!unseen && <button className="link min-h-9" onClick={() => { if (confirm(`Show “${g.title}” first in the wardrobe for ${feature.days} days, for ₹${feature.price} from your wallet?`)) void run(() => api("/api/brand/wallet", { json: { action: "feature", garment: g.id } })); }}>{g.featured_until ? "Extend" : "Feature"}</button>}</>}<button className="link min-h-9" onClick={() => run(() => api(`/api/brand/garments/${g.id}`, { method: "PATCH", json: { status: g.status === "hidden" ? "active" : "hidden" } }))}>{g.status === "hidden" ? "Show" : "Hide"}</button><button className="min-h-9 text-muted underline" onClick={() => { if (confirm(`Delete “${g.title}”? This cannot be undone.`)) void run(() => api(`/api/brand/garments/${g.id}`, { method: "DELETE" })); }}>Delete</button></div></div>
          </li>))}</ul>)}
      {pages > 1 && <nav aria-label="Pages" className="flex items-center justify-center gap-4">{page > 1 && <a className="link" href={`?page=${page - 1}`}>Previous</a>}<span>Page {page} of {pages}</span>{page < pages && <a className="link" href={`?page=${page + 1}`}>Next</a>}</nav>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} label={edit === "new" ? "Add clothes" : "Edit clothes"}>{edit && <ItemForm item={edit === "new" ? null : edit} onDone={() => { setEdit(null); router.refresh(); }} />}</Dialog>
      <Dialog open={!!promo} onClose={() => setPromo(null)} label="Promote this piece">{promo && <Promote key={promo.id} item={promo} />}</Dialog>
      <Dialog open={csv} onClose={() => { setCsv(false); router.refresh(); }} label="Import a list"><Import /></Dialog>
    </div>
  );
}

function ItemForm({ item, onDone }: { item: Item | null; onDone: () => void }) {
  const [v, setV] = useState({ title: item?.title ?? "", category: item?.category ?? "full", sku: item?.sku ?? "", price: item?.price?.toString() ?? "", product_url: item?.product_url ?? "", tags: item?.tags.join(", ") ?? "" });
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const on = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((c) => ({ ...c, [k]: e.target.value }));
  async function pick(f?: File) {
    if (!f) return;
    const file = await shrink(f); setPhoto({ file, url: URL.createObjectURL(file) });
    if (item) return;
    // The AI fills in blanks; anything already typed is kept.
    setBusy("Reading the photo…");
    try {
      const fd = new FormData(); fd.set("photo", file); fd.set("describe", "1");
      const { suggestion: s } = await api<{ suggestion: { title: string; category: string; tags: string[] } | null }>("/api/brand/garments", { form: fd });
      if (s) setV((c) => ({ ...c, title: c.title || s.title, category: c.title ? c.category : s.category, tags: c.tags || s.tags.join(", ") }));
    } catch { /* optional help */ }
    setBusy("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy("Saving…");
    try {
      const tags = v.tags.split(",").map((t) => t.trim()).filter(Boolean);
      if (item && !photo) await api(`/api/brand/garments/${item.id}`, { method: "PATCH", json: { title: v.title, category: v.category, sku: v.sku, price: v.price ? Number(v.price) : null, product_url: v.product_url || null, tags } });
      else {
        const fd = new FormData(); Object.entries(v).forEach(([k, x]) => fd.set(k, x)); if (photo) fd.set("photo", photo.file);
        if (item && v.sku !== item.sku) await api(`/api/brand/garments/${item.id}`, { method: "PATCH", json: { sku: v.sku } });
        await api("/api/brand/garments", { form: fd });
      }
      onDone();
    } catch (x) { setError(message(x)); setBusy(""); }
  }
  const src = photo?.url ?? item?.image_url;
  return (
    <form onSubmit={submit} className="grid gap-4">
      <h2 className="text-3xl">{item ? "Edit clothes" : "Add clothes"}</h2>
      <div className="flex gap-4">
        <label className="grid aspect-[3/4] w-32 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-brand/50 text-center font-medium text-brand has-focus-visible:outline-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src ? <img src={src} alt="Product photo. Press to change it" className="h-full w-full object-cover" /> : "Choose photo"}
          <input type="file" accept={PHOTO_TYPES} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} /></label>
        <p className="self-center text-[.95rem] text-muted">Show the whole outfit, front on, with every piece in the set visible.</p>
      </div>
      <label className="field">Name<input className="input" value={v.title} onChange={on("title")} required minLength={2} maxLength={200} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="field">Type<select className="input" value={v.category} onChange={on("category")}>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="field">Price (₹)<input className="input" type="number" min={0} step="any" value={v.price} onChange={on("price")} /></label>
      </div>
      <label className="field">Product code, if you use one<input className="input" value={v.sku} onChange={on("sku")} required={!!item} maxLength={100} /></label>
      <label className="field">Link to buy<input className="input" type="url" placeholder="https://" value={v.product_url} onChange={on("product_url")} /><span className="text-[.95rem] font-normal text-muted">Leave empty to take orders on WhatsApp (add your number in Settings).</span></label>
      <label className="field">Tags<input className="input" placeholder="wedding, red, silk" value={v.tags} onChange={on("tags")} /></label>
      <Alert>{error}</Alert><button className="btn" disabled={!!busy || !src}>{busy || "Save"}</button>
    </form>
  );
}

const SAMPLE = "sku,title,category,price,product_url,image_url,tags\nRED-01,Red Anarkali,full,2499,https://yourshop.com/red,https://yourshop.com/red.jpg,\"wedding, red\"\n";
function Import() {
  const [state, setState] = useState<{ total: number; done: number; failed: string[] } | null>(null), [error, setError] = useState("");
  async function go(f?: File) {
    if (!f) return;
    setError("");
    const rows = parseCsv(await f.text());
    if (!rows.length || !("sku" in rows[0]) || !("title" in rows[0])) { setError("The first line needs the column names, including sku and title. Use the example file as a guide."); return; }
    const s = { total: rows.length, done: 0, failed: [] as string[] }; setState({ ...s });
    const queue = rows.map((r, i) => ({ r, line: i + 2 }));
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const fd = new FormData(); Object.entries(q.r).forEach(([k, x]) => x && fd.set(k, x));
        try { await api("/api/brand/garments", { form: fd }); } catch (x) { s.failed.push(`Line ${q.line}: ${message(x)}`); }
        s.done++; setState({ ...s, failed: [...s.failed] });
      }
    }));
  }
  const running = state && state.done < state.total;
  return (
    <div className="grid gap-4">
      <h2 className="text-3xl">Import a list</h2><p className="text-muted">Upload a CSV file. Photos are fetched from the links in it. Items whose code you already have are updated. <a className="link" download="clothes-example.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}>Get an example file</a></p>
      <label className="btn has-focus-visible:outline-2">{running ? "Importing…" : "Choose CSV file"}<input type="file" accept=".csv,text/csv" className="sr-only" disabled={!!running} onChange={(e) => { void go(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <Alert>{error}</Alert>
      {state && <div role="status"><progress className="w-full accent-[#660000]" max={state.total} value={state.done} /><p>{running ? `${state.done} of ${state.total}. Keep this window open.` : `Finished: ${state.total - state.failed.length} saved${state.failed.length ? `, ${state.failed.length} not saved` : ""}.`}</p>{state.failed.length > 0 && <ul className="mt-2 max-h-40 overflow-y-auto text-[.95rem] text-[#8c1410]">{state.failed.map((f) => <li key={f}>{f}</li>)}</ul>}</div>}
    </div>
  );
}

const TONES = [["fun", "Fun"], ["elegant", "Elegant"], ["festive", "Festive"], ["minimal", "Simple"]];
/** A link that opens this piece ready to try on, and a post written by AI to go with it. */
function Promote({ item }: { item: Item }) {
  const [tone, setTone] = useState("elegant"), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState("");
  const link = `${location.origin}/tryon?piece=${item.id}`;
  const copy = async (what: string, value: string) => { try { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(""), 2200); } catch { setError("Could not copy. Select the text and copy it yourself."); } };
  const write = async () => { setBusy(true); setError(""); try { const p = await api<{ caption: string; hashtags: string[] }>(`/api/brand/garments/${item.id}/post`, { json: { tone } }); setText(`${p.caption}\n\n${p.hashtags.map((h) => `#${h}`).join(" ")}`); } catch (x) { setError(message(x)); } setBusy(false); };
  return (
    <div className="grid gap-3">
      <h2 className="text-2xl">Promote “{item.title}”</h2>
      <p className="text-muted">Post this link on Instagram, WhatsApp or in an email. It opens the piece ready to try on, with your Buy button.</p>
      <Alert>{error}</Alert>
      <div className="flex gap-2"><input readOnly value={link} aria-label="Try-on link" onFocus={(e) => e.target.select()} className="min-h-11 w-full min-w-0 rounded-lg border border-line px-3 text-[.95rem]" /><button className="btn btn-quiet shrink-0" onClick={() => copy("link", link)}>{copied === "link" ? "Copied ✓" : "Copy link"}</button></div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tone of the post">{TONES.map(([v, t]) => <button key={v} aria-pressed={tone === v} onClick={() => setTone(v)} className={`min-h-10 rounded-full px-4 text-[.95rem] ${tone === v ? "bg-brand text-white" : "bg-wash"}`}>{t}</button>)}</div>
      {text && <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={900} aria-label="Your post" className="w-full rounded-lg border border-line p-3" />}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy} onClick={write}>{busy ? "Writing…" : text ? "Write another" : "Write a post with AI"}</button>{text && <button className="btn btn-quiet" onClick={() => copy("post", `${text.trim()}\n${link}`)}>{copied === "post" ? "Copied ✓" : "Copy post and link"}</button>}</div>
      <p className="border-t border-line pt-3 text-[.95rem] text-muted">No model photos? <a className="link" href={link} target="_blank" rel="noopener">Try it on yourself</a>, then share the look from your wardrobe. This works once your brand is approved.</p>
    </div>
  );
}
