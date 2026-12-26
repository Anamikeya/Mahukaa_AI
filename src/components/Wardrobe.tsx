"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Measurements } from "@/db/schema";
import type { Piece } from "@/lib/closet";
import { AuthForm } from "./AuthForm";
import { api, follow, message, PHOTO_TYPES, rupees, shrink, type Look } from "./client";
import { LookViewer, type SavedLook } from "./LookViewer";
import type { Rect } from "./Scene";
import { Alert, Dialog, Logo } from "./ui";

const Scene = dynamic(() => import("./Scene"), { ssr: false });
export type Photo = { id: string; url: string; tips: string[] };
type Props = { user: { name: string; measurements: Measurements | null } | null; pieces: Piece[]; brands: { slug: string; name: string }[]; brand: string; piece: string; add: boolean; limit: number; demo: boolean };
type Panel = "" | "auth" | "photos" | "looks" | "size";

const media = (q: string) => (cb: () => void) => { const m = matchMedia(q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const CALM = "(prefers-reduced-motion: reduce)";
let gl: boolean | undefined;
const hasGl = () => (gl ??= (() => { try { const c = document.createElement("canvas").getContext("webgl2"); c?.getExtension("WEBGL_lose_context")?.loseContext(); return !!c; } catch { return false; } })());
const KINDS = [["", "Everything"], ["full", "Full outfits"], ["top", "Tops"], ["bottom", "Bottoms"]];

export function Wardrobe({ user, pieces: first, brands, brand: firstBrand, piece, add, limit, demo }: Props) {
  const [me, setMe] = useState(user), [pieces, setPieces] = useState(first), [index, setIndex] = useState(() => Math.max(0, first.findIndex((p) => p.id === piece)));
  const [photos, setPhotos] = useState<Photo[]>([]), [photo, setPhoto] = useState<Photo | null>(null), [looks, setLooks] = useState<SavedLook[]>([]), [left, setLeft] = useState(limit);
  const [base, setBase] = useState<SavedLook | null>(null), [done, setDone] = useState<SavedLook | null>(null), [busy, setBusy] = useState<Piece | null>(null);
  const [panel, setPanel] = useState<Panel>(add && user ? "photos" : ""), [view, setView] = useState<SavedLook | null>(null), [error, setError] = useState(""), [uploading, setUploading] = useState(false);
  const [brand, setBrand] = useState(firstBrand), [kind, setKind] = useState(""), [ask, setAsk] = useState(""), [reply, setReply] = useState(""), [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false), [simple, setSimple] = useState(false), [mirror, setMirror] = useState<Rect | null>(null);
  const waiting = useRef<Piece | null>(add && user ? first.find((p) => p.id === piece) ?? null : null), alive = useRef(true), search = useRef(0);
  const calm = useSyncExternalStore(media(CALM), () => matchMedia(CALM).matches, () => false);
  const three = useSyncExternalStore(() => () => {}, hasGl, () => true) && !simple;
  const now = pieces[index] as Piece | undefined;

  useEffect(() => { alive.current = true; const t = setTimeout(() => setOpen(true), 700); return () => { alive.current = false; clearTimeout(t); }; }, []);
  const load = useCallback(async () => {
    const [p, l] = await Promise.all([api<{ photos: Photo[] }>("/api/photos"), api<{ looks: SavedLook[]; left: number }>("/api/looks")]);
    setPhotos(p.photos); setPhoto((c) => p.photos.find((x) => x.id === c?.id) ?? p.photos[0] ?? null); setLooks(l.looks); setLeft(l.left);
    return p.photos;
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the signed-in person's photos once
  useEffect(() => { if (user) load().catch(() => {}); }, [user, load]);

  async function find(q: string, b: string, k: string, stylist = false) {
    const n = ++search.current; setSearching(true); setError("");
    try {
      const r = await api<{ pieces: Piece[]; reply: string | null }>(`/api/closet?${new URLSearchParams({ q, brand: b, category: k, ...(stylist ? { ask: "1" } : {}) })}`);
      if (n !== search.current) return;
      setPieces(r.pieces); setIndex(0); setReply(q ? r.reply ?? (r.pieces.length ? `${r.pieces.length} pieces for “${q}”` : "Nothing matched. Try other words.") : "");
    } catch (e) { if (n === search.current) setError(message(e)); }
    if (n === search.current) setSearching(false);
  }
  const clear = () => { setAsk(""); void find("", brand, kind); };

  const start = useCallback(async (p: Piece, on: Photo | null, over: SavedLook | null) => {
    setBusy(p); setDone(null); setError("");
    try {
      const r = await api<{ look: Look; left?: number }>("/api/looks", { json: { garment: p.id, ...(over ? { look: over.id } : { photo: on!.id }) } });
      if (r.left !== undefined) setLeft(r.left);
      const l = r.look.status === "processing" ? await follow(async () => (await api<{ look: Look }>(`/api/looks/${r.look.id}`)).look, () => alive.current) : r.look;
      if (!l) return;
      if (l.status === "failed") throw Object.assign(new Error(), { shown: l.error });
      const look: SavedLook = { id: l.id, image_url: l.image_url!, saved: false, title: p.title, brand: p.brand, garment: p.id, buy: p.buy };
      setLooks((c) => { const old = c.find((x) => x.id === look.id); return [{ ...look, saved: old?.saved ?? false }, ...c.filter((x) => x.id !== look.id)]; });
      setDone(look);
    } catch (e) { setError((e as { shown?: string }).shown ?? message(e)); load().catch(() => {}); }
    setBusy(null);
  }, [load]);
  const tryOn = useCallback((p: Piece) => {
    if (busy) return;
    if (!me || (!photo && !base)) { waiting.current = p; setPanel(me ? "photos" : "auth"); return; }
    void start(p, photo, base);
  }, [busy, me, photo, base, start]);

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const fd = new FormData(); fd.set("photo", await shrink(file));
      const { photo: p } = await api<{ photo: Photo }>("/api/photos", { form: fd });
      setPhotos((c) => [p, ...c]); setPhoto(p); setBase(null); setDone(null);
      if (!p.tips.length || waiting.current) setPanel("");
      const w = waiting.current; waiting.current = null;
      if (w) void start(w, p, null);
    } catch (e) { setError(message(e)); }
    setUploading(false);
  }
  async function removePhoto(p: Photo) {
    if (!confirm("Delete this photo for good? Looks you made with it stay until you delete them.")) return;
    try { await api(`/api/photos/${p.id}`, { method: "DELETE" }); const rest = photos.filter((x) => x.id !== p.id); setPhotos(rest); if (photo?.id === p.id) { setPhoto(rest[0] ?? null); setDone(null); } } catch (e) { setError(message(e)); }
  }
  const lookChange = (l: SavedLook | null, id: string) => {
    setLooks((c) => (l ? c.map((x) => (x.id === id ? l : x)) : c.filter((x) => x.id !== id)));
    if (l) { setView(l); return; }
    setView(null); if (done?.id === id) setDone(null); if (base?.id === id) setBase(null);
  };
  const addPiece = (l: SavedLook) => { setBase(l); setDone(null); setView(null); setPanel(""); };
  const close = () => { setPanel(""); waiting.current = null; setError(""); };

  const before = base?.image_url ?? photo?.url ?? null, shownImage = done?.image_url ?? before;
  const status = busy ? `Dressing you in ${busy.title}…` : uploading ? "Checking your photo…" : "";
  const mirrorButton = busy ? null : done ? { text: "Open this look", go: () => setView(looks.find((l) => l.id === done.id) ?? done) } : before ? null : { text: "Add your photo", go: () => setPanel(me ? "photos" : "auth") };
  const onMirror = useCallback((r: Rect) => setMirror(r), []);
  const counter = useMemo(() => (pieces.length ? `${index + 1} of ${pieces.length}` : ""), [pieces.length, index]);

  const filters = (
    <div className="flex max-w-full items-center justify-center gap-2 text-[.95rem]">
      <select aria-label="Type of clothes" value={kind} onChange={(e) => { setKind(e.target.value); void find(ask.trim(), brand, e.target.value); }} className="min-h-10 rounded-full bg-[#4a1519] px-3">{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      {brands.length > 1 && <select aria-label="Brand" value={brand} onChange={(e) => { setBrand(e.target.value); void find(ask.trim(), e.target.value, kind); }} className="min-h-10 max-w-36 rounded-full bg-[#4a1519] px-3"><option value="">All brands</option>{brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>}
      <button className="min-h-10 whitespace-nowrap rounded-full px-2 underline underline-offset-4" onClick={() => setSimple((s) => !s)}>{simple ? "3D view" : "Simple view"}</button>
    </div>
  );
  return (
    <main className="on-dark relative flex h-dvh min-h-[34rem] flex-col overflow-hidden bg-[#2b0b0e] text-white">
      <h1 className="sr-only">Your wardrobe</h1>
      {three && <div className="absolute inset-0"><Scene pieces={pieces} index={index} onIndex={setIndex} onTry={tryOn} open={open} before={before} after={done?.image_url ?? null} busy={!!busy} calm={calm} onMirror={onMirror} /></div>}

      <header className="pointer-events-none relative z-10 grid gap-2 px-4 pt-3 [&_:is(a,button,input,select)]:pointer-events-auto md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Logo light />
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 max-lg:order-last max-lg:basis-full ">
            <form className="flex w-full min-w-0 max-w-md gap-2" role="search" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) void find(ask.trim(), brand, kind, true); else clear(); }}>
              <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={200} aria-label="Tell the stylist what you need" placeholder="A winter wedding, under ₹3,000" className="min-h-11 w-full min-w-0 rounded-full bg-white/95 px-5 text-ink placeholder:text-muted" />
              <button className="btn btn-light" disabled={searching}>{searching ? "Looking…" : "Style me"}</button>
            </form>
            <div className="max-sm:hidden">{filters}</div>
          </div>
          <nav className="flex items-center gap-1.5 text-[.95rem] md:gap-2" aria-label="Your wardrobe">
            {me ? <>
              <button className="btn btn-glass !px-4" onClick={() => setPanel("photos")}>Photos</button>
              <button className="btn btn-glass !px-4" onClick={() => setPanel("looks")}>Looks{looks.length ? ` (${looks.length})` : ""}</button>
              <Link href="/account" className="btn btn-glass !px-4 max-sm:hidden">Account</Link>
            </> : <button className="btn btn-light" onClick={() => setPanel("auth")}>Sign up</button>}
          </nav>
        </div>
        {reply && <p className="rise mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-[#3a1013]/90 px-4 py-1.5 text-center" role="status">{reply}<button onClick={clear} className="shrink-0 underline underline-offset-4">Clear</button></p>}
      </header>

      {three ? (
        <div className="pointer-events-none relative min-h-0 flex-1">
          {mirror && <div className="fixed z-10 grid content-end justify-items-center gap-2 pb-4 text-center" style={{ left: mirror.x, top: mirror.y, width: mirror.w, height: mirror.h }}>
            {!before && !busy && <p className="px-6 text-[#431014] max-sm:hidden">This mirror is yours. Add one photo and drag clothes onto it.</p>}
            {mirrorButton && <button className="btn pointer-events-auto rise !px-4" onClick={mirrorButton.go}>{mirrorButton.text}</button>}
          </div>}
        </div>
      ) : (
        <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(7rem,2fr)_3fr] gap-3 px-4 py-3 md:gap-6 md:px-6">
          <div className="grid min-h-0 content-center justify-items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shownImage ? <img src={shownImage} alt={done ? `You wearing ${done.title}` : "Your photo"} className={`min-h-0 max-h-full rounded-xl object-contain ${busy ? "animate-pulse" : ""}`} /> : null}
            {mirrorButton && <button className="btn btn-light !px-4" onClick={mirrorButton.go}>{mirrorButton.text}</button>}
          </div>
          <ul className="grid min-h-0 auto-rows-max grid-cols-2 gap-2 overflow-y-auto md:grid-cols-4 lg:grid-cols-5" aria-label="Clothes">
            {pieces.map((p, i) => <li key={p.id}><button onClick={() => setIndex(i)} aria-pressed={i === index} className={`w-full rounded-lg p-1 text-left ${i === index ? "bg-blush text-ink" : "bg-white/10"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-md object-cover" /><span className="line-clamp-2 px-1 py-1 text-[.9rem] leading-tight">{p.title}</span></button></li>)}
          </ul>
        </div>
      )}

      <footer className="relative z-10 mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-2 px-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        {(status || (error && !panel)) && <p role="status" className={`rise justify-self-center rounded-2xl px-4 py-2 text-center ${status ? "bg-[#3a1013]/90" : "bg-[#fdeceb] text-[#8c1410]"}`}>{status || error}</p>}
        {now ? (
          <section aria-label="Selected piece" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-white p-3 text-ink shadow-xl sm:flex-nowrap">
            <button className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wash text-2xl disabled:opacity-30" aria-label="Previous piece" disabled={pieces.length < 2} onClick={() => setIndex((index + pieces.length - 1) % pieces.length)}>‹</button>
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="truncate font-medium">{now.title}</p>
              <p className="truncate text-[.95rem] text-muted">{now.brand}{now.price != null && <> · <span className="text-ink">{rupees(now.price)}</span></>}<span className="max-sm:hidden"> · {counter}</span></p>
              <button className="text-left text-[.95rem] text-brand underline underline-offset-3" onClick={() => setPanel(me ? "size" : "auth")}>{now.size ? `Your size: ${now.size.size}. ${now.size.note}` : me?.measurements && Object.keys(me.measurements).length ? "No size close to your measurements" : "Find my size"}</button>
            </div>
            <button className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wash text-2xl disabled:opacity-30 sm:order-last" aria-label="Next piece" disabled={pieces.length < 2} onClick={() => setIndex((index + 1) % pieces.length)}>›</button>
            <div className="flex w-full gap-2 sm:w-auto">
              {now.buy && <a href={`/go/${now.id}`} target="_blank" rel="noopener" className="btn btn-quiet flex-1">Buy</a>}
              <button className="btn flex-1" disabled={!!busy} onClick={() => tryOn(now)}>{base ? "Add to look" : "Try it on"}</button>
            </div>
          </section>
        ) : <p className="rounded-2xl bg-white p-4 text-center text-ink">{searching ? "Looking through the rail…" : reply ? "Nothing on the rail for that." : "The rail is empty for now. New clothes appear here as brands join."}</p>}
        <p className="text-center text-[.9rem] text-white/80">
          {demo && <span className="max-sm:hidden">Demo mode: looks are placeholders until the AI is connected. </span>}
          {base ? <>Adding to your “{base.title}” look. <button className="underline underline-offset-4" onClick={() => setBase(null)}>Start fresh</button></> : me ? `${left} of ${limit} try-ons left today` : "Drag a piece onto the mirror, or press Try it on"}
        </p>
        <div className="sm:hidden">{filters}</div>
      </footer>

      <Dialog open={panel === "auth"} onClose={close} label="Create your wardrobe"><AuthForm onDone={() => { /* A full load, so the page comes back signed in. */ // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        location.assign(`/tryon?${new URLSearchParams({ ...(brand && { brand }), ...((waiting.current ?? now) && { piece: (waiting.current ?? now)!.id }), add: "1" })}`); }} /></Dialog>

      <Dialog open={panel === "photos"} onClose={close} label="Your photos" className="!w-[min(40rem,calc(100vw-2rem))]">
        <h2 className="mb-1 text-3xl">Your photos</h2><p className="mb-4 text-muted">Stand facing the camera, alone, in good light, with your whole body in view. Only you can see these.</p>
        <Alert>{error}</Alert>
        {photo && photo.tips.length > 0 && <p className="mt-2 rounded-lg bg-blush/60 px-3 py-2">{photo.tips[0]} You can still use it.</p>}
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <li><label className="grid aspect-[3/4] place-items-center rounded-xl border-2 border-dashed border-brand/50 p-2 text-center font-medium text-brand hover:bg-wash has-focus-visible:outline-2">{uploading ? "Checking…" : "Add a photo"}<input type="file" accept={PHOTO_TYPES} className="sr-only" disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label></li>
          {photos.map((p, i) => <li key={p.id} className="relative">
            <button onClick={() => { setPhoto(p); setBase(null); setDone(null); setPanel(""); const w = waiting.current; waiting.current = null; if (w) void start(w, p, null); }} aria-label={`Use photo ${i + 1}`} aria-pressed={p.id === photo?.id} className={`block w-full overflow-hidden rounded-xl ring-3 ${p.id === photo?.id ? "ring-brand" : "ring-transparent"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-[3/4] w-full object-cover object-top" /></button>
            <button onClick={() => removePhoto(p)} className="mt-1 min-h-9 w-full text-[.95rem] text-muted underline underline-offset-3">Delete</button>
          </li>)}
        </ul>
      </Dialog>

      <Dialog open={panel === "looks"} onClose={close} label="Your looks" className="!w-[min(52rem,calc(100vw-2rem))]">
        <Looks looks={looks} onOpen={setView} />
      </Dialog>
      <Dialog open={panel === "size"} onClose={close} label="Find my size">
        <SizeForm value={me?.measurements ?? null} onSaved={(measurements) => { setMe((m) => m && { ...m, measurements }); setPanel(""); const keep = now?.id; void find(ask.trim(), brand, kind).then(() => setPieces((c) => { const i = c.findIndex((p) => p.id === keep); if (i > 0) setTimeout(() => setIndex(i)); return c; })); }} />
      </Dialog>
      {view && <LookViewer key={view.id} look={view} photo={photo?.url ?? null} onClose={() => setView(null)} onChange={lookChange} onAdd={addPiece} />}
    </main>
  );
}

function Looks({ looks, onOpen }: { looks: SavedLook[]; onOpen: (l: SavedLook) => void }) {
  const [only, setOnly] = useState(false), [pair, setPair] = useState<string[] | null>(null);
  const list = looks.filter((l) => !only || l.saved), two = pair?.map((id) => looks.find((l) => l.id === id)).filter((l) => !!l) ?? [];
  return (
    <>
      <h2 className="text-3xl">Your looks</h2>
      {!looks.length ? <p className="mt-2 text-muted">Everything you try on is kept here, private to you.</p> : <div className="my-3 flex flex-wrap gap-2">
        <button className={`btn ${only ? "" : "btn-quiet"}`} aria-pressed={only} onClick={() => setOnly(!only)}>Favourites</button>
        <button className={`btn ${pair ? "" : "btn-quiet"}`} aria-pressed={!!pair} onClick={() => setPair(pair ? null : [])}>Compare two</button>
      </div>}
      {pair && <p role="status" className="mb-3 text-muted">{two.length < 2 ? `Choose ${2 - two.length} look${two.length ? "" : "s"} below.` : "Side by side. Choose another look to swap it in."}</p>}
      {two.length === 2 && <div className="mb-5 grid grid-cols-2 gap-3">{two.map((l) => <figure key={l.id}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={l.image_url} alt={`You wearing ${l.title}`} className="w-full rounded-xl" /><figcaption className="mt-1">{l.title}</figcaption></figure>)}</div>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {list.map((l) => <li key={l.id}><button className={`w-full rounded-xl text-left ring-3 ${pair?.includes(l.id) ? "ring-brand" : "ring-transparent"}`} aria-pressed={pair ? pair.includes(l.id) : undefined}
          onClick={() => (pair ? setPair(pair.includes(l.id) ? pair.filter((x) => x !== l.id) : [...pair.slice(-1), l.id]) : onOpen(l))}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={l.image_url} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-xl object-cover object-top" /><span className="mt-1 line-clamp-2 px-1 leading-tight">{l.saved && <span aria-label="Favourite" className="text-brand">♥ </span>}{l.title}</span></button></li>)}
      </ul>
      {looks.length > 0 && !list.length && <p className="text-muted">No favourites yet. Open a look and press the heart.</p>}
    </>
  );
}

function SizeForm({ value, onSaved }: { value: Measurements | null; onSaved: (m: Measurements) => void }) {
  const [error, setError] = useState(""), [cm, setCm] = useState(false);
  const show = (n?: number) => (n ? String(cm ? Math.round(n * 2.54) : n) : "");
  return (
    <form className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget), m: Measurements = {};
      for (const k of ["bust", "waist", "hip"] as const) { const n = Number(f.get(k)); if (n) m[k] = cm ? Math.round((n / 2.54) * 10) / 10 : n; }
      try { await api("/api/me", { method: "PATCH", json: m }); onSaved(m); } catch (x) { setError(message(x)); }
    }}>
      <h2 className="text-3xl">Find my size</h2>
      <p className="text-muted">Measure around your body, not your clothes. Fill in what you know. Each brand’s own size chart is used.</p>
      <div className="flex gap-2" role="group" aria-label="Units">{[false, true].map((c) => <button type="button" key={String(c)} className={`btn ${cm === c ? "" : "btn-quiet"}`} aria-pressed={cm === c} onClick={() => setCm(c)}>{c ? "cm" : "inches"}</button>)}</div>
      <div className="grid grid-cols-3 gap-3" key={String(cm)}>{(["bust", "waist", "hip"] as const).map((k) => <label key={k} className="field capitalize">{k}<input name={k} type="number" inputMode="decimal" step="any" min={0} className="input" defaultValue={show(value?.[k])} /></label>)}</div>
      <Alert>{error}</Alert><button className="btn">Show my sizes</button>
      <p className="text-[.95rem] text-muted">The try-on image shows style, not fit. Use this suggestion for fit.</p>
    </form>
  );
}
