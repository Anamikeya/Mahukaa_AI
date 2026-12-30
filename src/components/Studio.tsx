"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLAIN, type Area, type Design, type Layer, type Stroke } from "@/lib/layers";
import { api, follow, message, type Look } from "./client";
import { saveFile } from "./look";
import { Bar, Pic, type SavedLook } from "./shop";
import { Alert, CancelTry, holdFor, Icon, type Hold } from "./ui";
import { partMask } from "./vision";

const WHERE: [Area, string][] = [["background", "Background"], ["clothes", "Clothes"], ["hair", "Hair"], ["brush", "Paint an area"], ["all", "Whole picture"]];
const IDEAS: Record<Area, string[]> = {
  background: ["Palace courtyard at sunset", "Garden wedding with fairy lights", "Plain cream studio", "Rainy city street at night"],
  clothes: ["Make it emerald green", "Add gold zari embroidery", "Make the fabric silk"],
  hair: ["Low bun with white jasmine", "Soft loose waves", "Long side braid"],
  brush: ["Add a gold clutch bag", "Add jhumka earrings", "Remove this"],
  all: ["Walking towards the camera", "One hand on the hip", "Turn slightly to the side", "Warm golden hour light"],
};
const COLOURS = ["#ffffff", "#f1ddd3", "#d3a45c", "#660000", "#1b1213"];
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); return c; };
function paint(g: CanvasRenderingContext2D, strokes: Stroke[], w: number, h: number) {
  g.lineCap = g.lineJoin = "round";
  for (const s of strokes) { g.lineWidth = (s.r / 500) * w; g.beginPath(); g.moveTo((s.p[0] / 1000) * w, (s.p[1] / 1000) * h); for (let i = 0; i + 1 < s.p.length; i += 2) g.lineTo((s.p[i] / 1000) * w, (s.p[i + 1] / 1000) * h); g.stroke(); }
}
/** Drawn small and enlarged, which softens the edge in every browser. */
function brushMask(strokes: Stroke[], w: number, h: number) { const c = sheet(w / 7, h / 7), g = c.getContext("2d")!; g.strokeStyle = "#000"; paint(g, strokes, c.width, c.height); return c; }

/** Edits a look in layers. AI changes, words and light can each be hidden, faded, moved or removed, and the look underneath is never altered. */
export function Studio({ look, left, onLeft, onBack }: { look: SavedLook; left: number; onLeft: (n: number) => void; onBack: () => void }) {
  const view = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), alive = useRef(true), drag = useRef<{ x: number; y: number } | null>(null), stroke = useRef<Stroke | null>(null);
  const [design, setDesign] = useState<Design | null>(null), [past, setPast] = useState<Design[]>([]), [urls, setUrls] = useState<Record<string, string>>({}), [pics, setPics] = useState<Record<string, HTMLImageElement>>({}), [masks, setMasks] = useState<Record<string, HTMLCanvasElement>>({});
  const [area, setArea] = useState<Area>("background"), [words, setWords] = useState(""), [marks, setMarks] = useState<Stroke[]>([]), [size, setSize] = useState(45), [pick, setPick] = useState("");
  const [hold, setHold] = useState<Hold | null>(null), [busy, setBusy] = useState(""), [error, setError] = useState(""), [plain, setPlain] = useState(false), [saved, setSaved] = useState(true);
  const base = pics.base, layers = useMemo(() => design?.layers ?? [], [design]), tune = design?.tune ?? PLAIN.tune, chosen = layers.find((l) => l.id === pick);

  useEffect(() => {
    alive.current = true;
    (async () => {
      const [b, r] = await Promise.all([picture(look.image_url), api<{ design: Design; edits: { id: string; image_url: string }[] }>(`/api/looks/${look.id}/edits`)]);
      const u = Object.fromEntries(r.edits.map((e) => [e.id, e.image_url])), used = r.design.layers.filter((l) => l.kind !== "ai" || u[l.edit]);
      const loaded = await Promise.all(used.flatMap((l) => (l.kind === "ai" ? [picture(u[l.edit]).then((i) => [l.edit, i] as const)] : [])));
      if (!alive.current) return;
      setUrls(u); setPics({ base: b, ...Object.fromEntries(loaded) }); setDesign({ ...r.design, layers: used });
    })().catch((e) => alive.current && setError(message(e)));
    return () => { alive.current = false; };
  }, [look.id, look.image_url]);

  // Cut-outs are worked out on this device, once for each layer.
  const cutting = useRef(new Set<string>());
  useEffect(() => {
    if (!base) return;
    for (const l of layers) {
      if (l.kind !== "ai" || l.area === "all" || masks[l.id] || cutting.current.has(l.id) || !pics[l.edit]) continue;
      cutting.current.add(l.id);
      (l.area === "brush" ? Promise.resolve(brushMask(l.strokes ?? [], base.naturalWidth, base.naturalHeight)) : partMask(l.area, [base, pics[l.edit]]))
        .then((m) => { if (alive.current) setMasks((c) => ({ ...c, [l.id]: m })); })
        .catch((e) => { console.error("mask", e); cutting.current.delete(l.id); if (alive.current) setError("This device could not cut out that part, so the layer is hidden. Try “Whole picture” instead."); });
    }
  }, [layers, base, pics, masks]);

  const draw = useCallback((c: HTMLCanvasElement, only = false) => {
    if (!base) return;
    const w = (c.width = base.naturalWidth), h = (c.height = base.naturalHeight), g = c.getContext("2d")!;
    g.drawImage(base, 0, 0, w, h);
    if (only) return;
    for (const l of layers) {
      if (!l.on) continue;
      g.globalAlpha = l.opacity;
      if (l.kind === "text") {
        const px = (l.size / 100) * w; g.font = `600 ${px}px ${getComputedStyle(document.body).getPropertyValue("--font-playfair") || "Georgia"}, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = l.color; g.shadowColor = l.color === "#1b1213" || l.color === "#660000" ? "rgb(255 255 255 / .5)" : "rgb(0 0 0 / .45)"; g.shadowBlur = px / 4;
        g.fillText(l.text, l.x * w, l.y * h); g.shadowBlur = 0; g.shadowColor = "transparent";
      } else if (pics[l.edit] && l.area === "all") g.drawImage(pics[l.edit], 0, 0, w, h);
      else if (pics[l.edit] && masks[l.id]) { const t = sheet(w, h), k = t.getContext("2d")!; k.drawImage(pics[l.edit], 0, 0, w, h); k.globalCompositeOperation = "destination-in"; k.imageSmoothingQuality = "high"; k.drawImage(masks[l.id], 0, 0, w, h); g.drawImage(t, 0, 0); }
      g.globalAlpha = 1;
    }
  }, [base, layers, pics, masks]);
  useEffect(() => { if (view.current) draw(view.current, plain); }, [draw, plain]);
  const drawMarks = useCallback(() => { const c = over.current; if (!c || !base) return; c.width = 600; c.height = Math.round((600 * base.naturalHeight) / base.naturalWidth); const g = c.getContext("2d")!; g.strokeStyle = "#d1145a"; paint(g, stroke.current ? [...marks, stroke.current] : marks, c.width, c.height); }, [base, marks]);
  useEffect(drawMarks, [drawMarks, area]);

  // Saves by itself a moment after the last change.
  const latest = useRef<Design | null>(null);
  const store = useCallback(async () => { const d = latest.current; if (!d) return; latest.current = null; try { await api(`/api/looks/${look.id}/edits`, { method: "PUT", json: d }); if (alive.current && !latest.current) setSaved(true); } catch (e) { latest.current ??= d; if (alive.current) setError(message(e)); } }, [look.id]);
  useEffect(() => { if (saved) return; const t = setTimeout(() => void store(), 700); return () => clearTimeout(t); }, [design, saved, store]);
  useEffect(() => () => { void store(); }, [store]);
  const change = useCallback((f: (d: Design) => Design, undo = true) => {
    setDesign((d) => { if (!d) return d; const n = f(d); latest.current = n; return n; }); setSaved(false);
    if (undo && design) setPast((p) => [...p.slice(-29), design]);
  }, [design]);
  const edit = (id: string, set: Partial<Layer>, undo = true) => change((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? ({ ...l, ...set } as Layer) : l)) }), undo);
  const move = (id: string, by: number) => change((d) => { const a = [...d.layers], i = a.findIndex((l) => l.id === id), j = i + by; if (j < 0 || j >= a.length) return d; [a[i], a[j]] = [a[j], a[i]]; return { ...d, layers: a }; });
  const undo = () => { const d = past.at(-1); if (!d) return; setPast(past.slice(0, -1)); setDesign(d); latest.current = d; setSaved(false); };

  async function make(request: string) {
    const prompt = request.trim(); if (!prompt || busy || !design) return;
    if (area === "brush" && !marks.length) { setError("Paint over the part you want to change first."); return; }
    setBusy(prompt); setError(""); setPick("");
    try {
      // Each change starts from the one before it, so a new pose keeps the new background.
      const top = design.layers.findLast((l) => l.kind === "ai" && l.on), strokes = area === "brush" ? marks : undefined;
      const r = await api<{ look: Look; left: number; cancel_ms: number }>(`/api/looks/${look.id}/edits`, { json: { prompt, area, strokes, on: top?.kind === "ai" ? top.edit : undefined } });
      onLeft(r.left); setHold(holdFor(`/api/looks/${r.look.id}`, r.cancel_ms));
      const e = r.look.status === "processing" ? await follow(async () => (await api<{ look: Look }>(`/api/looks/${r.look.id}`)).look, () => alive.current) : r.look;
      if (!e) return;
      if (e.status === "failed" || !e.image_url) { onLeft(r.left + 1); setError(e.error ?? "Something went wrong. Please try again."); setBusy(""); return; }
      const img = await picture(e.image_url), id = newKey();
      setUrls((u) => ({ ...u, [e.id]: e.image_url! })); setPics((p) => ({ ...p, [e.id]: img }));
      change((d) => ({ ...d, layers: [...d.layers, { kind: "ai", id, edit: e.id, name: prompt, area, strokes, on: true, opacity: 1 }] }));
      setPick(id); setMarks([]); setWords("");
    } catch (e) { setError(message(e)); }
    setBusy("");
  }
  const addText = () => { const id = newKey(); change((d) => ({ ...d, layers: [...d.layers, { kind: "text", id, text: "Your words", x: 0.5, y: 0.88, size: 9, color: "#ffffff", on: true, opacity: 1 }] })); setPick(id); };
  /** The finished picture. Light and colour are worked out by hand, because Safari cannot draw them. */
  async function file() {
    const c = document.createElement("canvas"); draw(c);
    const g = c.getContext("2d")!, L = tune.light / 100, K = tune.contrast / 100, S = tune.colour / 100;
    if (L !== 1 || K !== 1 || S !== 1) { const px = g.getImageData(0, 0, c.width, c.height), d = px.data; for (let i = 0; i < d.length; i += 4) { const v = [0, 1, 2].map((n) => Math.min(255, Math.max(0, (Math.min(255, d[i + n] * L) - 127.5) * K + 127.5))), y = 0.213 * v[0] + 0.715 * v[1] + 0.072 * v[2]; for (let n = 0; n < 3; n++) d[i + n] = y + (v[n] - y) * S; } g.putImageData(px, 0, 0); }
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.93)); if (!b) throw new Error("no picture");
    return new File([b], "mahukaa-look.jpg", { type: "image/jpeg" });
  }
  const send = (save: boolean) => { setError(""); file().then((f) => saveFile(f, save)).catch((e) => setError(message(e))); };

  const spot = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const down = (e: React.PointerEvent) => {
    if (busy || !base) return; e.currentTarget.setPointerCapture(e.pointerId); const p = spot(e);
    if (area === "brush" && chosen?.kind !== "text") { stroke.current = { r: size, p: [Math.round(p.x * 1000), Math.round(p.y * 1000)] }; drawMarks(); } else if (chosen?.kind === "text") { drag.current = { x: p.x - chosen.x, y: p.y - chosen.y }; edit(chosen.id, {}); } else setPlain(true);
  };
  const glide = (e: React.PointerEvent) => {
    const p = spot(e), s = stroke.current;
    if (s && s.p.length < 1998) { s.p.push(Math.min(1200, Math.max(-200, Math.round(p.x * 1000))), Math.min(1200, Math.max(-200, Math.round(p.y * 1000)))); drawMarks(); }
    else if (drag.current && chosen?.kind === "text") edit(chosen.id, { x: Math.min(1, Math.max(0, p.x - drag.current.x)), y: Math.min(1, Math.max(0, p.y - drag.current.y)) }, false);
  };
  const up = () => { const s = stroke.current; stroke.current = null; if (s) setMarks((m) => [...m.slice(-58), s]); drag.current = null; setPlain(false); };

  const slider = "w-full accent-[#660000]", painting = area === "brush" && chosen?.kind !== "text", waiting = layers.some((l) => l.kind === "ai" && l.on && l.area !== "all" && !masks[l.id]) && !error;
  return (
    <>
      <Bar title="Edit your look" onBack={onBack}><button className="round disabled:opacity-40" disabled={!past.length} onClick={undo} aria-label="Undo"><Icon name="back" size={20} className="rotate-[-35deg]" /></button></Bar>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-10">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <div className={`relative mx-auto w-fit overflow-hidden rounded-[2rem] bg-blush shadow-lift ${busy ? "sheen" : ""}`}>
            {!base && !error && <p className="grid aspect-[3/4] w-72 place-content-center text-muted">Opening your look…</p>}
            <canvas ref={view} aria-label="Your look with its layers" role="img" className={`block max-h-[72dvh] max-w-full ${base ? "" : "hidden"}`} style={plain ? undefined : { filter: `brightness(${tune.light}%) contrast(${tune.contrast}%) saturate(${tune.colour}%)` }} />
            <canvas ref={over} className={`absolute inset-0 h-full w-full opacity-50 ${painting || chosen?.kind === "text" ? "touch-none" : ""} ${painting ? "cursor-crosshair" : chosen?.kind === "text" ? "cursor-move" : ""}`} onPointerDown={down} onPointerMove={glide} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
            {busy && <div className="absolute inset-x-0 bottom-4 z-10 flex justify-center"><CancelTry hold={hold} onError={setError} /></div>}
            {(busy || waiting) && <p role="status" className="glass absolute inset-x-6 top-4 z-10 truncate px-4 py-2 text-center text-sm font-medium">{busy ? `Making: ${busy}` : "Cutting out the layer…"}</p>}
          </div>
          <p className="mt-3 text-center text-sm text-muted">{painting ? "Paint over the part to change." : chosen?.kind === "text" ? "Drag your words into place." : "Press and hold the picture to see it without edits."}</p>
          <div className="mt-3 grid grid-cols-2 gap-3"><button className="cta" disabled={!base || waiting} onClick={() => send(true)}>Download</button><button className="cta" disabled={!base || waiting} onClick={() => send(false)}>Share</button></div>
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <Alert>{error}</Alert>
          <section className="card !rounded-[2rem] p-5"><h2 className="text-xl">Change it with AI</h2>
            <div className="no-bar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 py-1" role="group" aria-label="What to change">{WHERE.map(([v, t]) => <button key={v} className="chip !bg-cream aria-pressed:!bg-brand" aria-pressed={area === v} disabled={!!busy} onClick={() => { setArea(v); setPick(""); setError(""); }}>{t}</button>)}</div>
            {area === "brush" && <div className="mt-3 flex items-center gap-3 text-sm"><label className="flex flex-1 items-center gap-3">Brush<input type="range" min={12} max={140} value={size} onChange={(e) => setSize(Number(e.target.value))} className={slider} /></label><button className="link min-h-11 disabled:opacity-40" disabled={!marks.length} onClick={() => setMarks([])}>Clear</button></div>}
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void make(words); }}><input value={words} onChange={(e) => setWords(e.target.value)} maxLength={200} aria-label="Describe the change" placeholder="Describe the change" className="min-h-12 w-full min-w-0 rounded-full bg-cream px-5 placeholder:text-muted" /><button className="round !h-12 !w-12 !bg-brand !text-white disabled:opacity-50" disabled={!!busy || !words.trim() || left < 1} aria-label="Make this change"><Icon name="sparkle" size={20} /></button></form>
            <div className="mt-3 flex flex-wrap gap-2">{IDEAS[area].map((t) => <button key={t} disabled={!!busy} onClick={() => setWords(t)} className="min-h-10 rounded-full bg-blush/60 px-4 text-sm text-brand-dark hover:bg-blush disabled:opacity-50">{t}</button>)}</div>
            <p className="mt-3 text-sm text-muted">{left ? `Each change uses one of your ${left} try-ons.` : <>You have used today’s free try-ons. <Link href="/credits" className="link">Get more</Link> or come back tomorrow.</>}{area === "clothes" && " The store may not sell the changed version."}</p>
          </section>

          <section className="card !rounded-[2rem] p-5"><div className="flex items-baseline justify-between"><h2 className="text-xl">Layers</h2><span className="text-sm text-muted" role="status">{saved ? "Saved" : "Saving…"}</span></div>
            <ul className="mt-3 grid gap-2">
              {layers.map((l, i) => <li key={l.id} className={`rise rounded-2xl p-2 ${pick === l.id ? "bg-blush/50" : "bg-cream"}`}>
                <div className="flex items-center gap-3"><button className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={pick === l.id} onClick={() => setPick(pick === l.id ? "" : l.id)}>{l.kind === "ai" ? <Pic src={urls[l.edit]} className="h-12 w-10 rounded-xl" /> : <span className="display grid h-12 w-10 place-items-center rounded-xl bg-white text-lg font-bold text-brand">T</span>}<span className="min-w-0"><span className="block truncate font-medium">{l.kind === "ai" ? l.name : l.text || "Words"}</span><span className="block text-[.8rem] text-muted">{l.kind === "ai" ? WHERE.find(([v]) => v === l.area)![1] : "Words"}</span></span></button>
                  <label className="flex min-h-11 items-center gap-2 pr-2 text-sm"><input type="checkbox" checked={l.on} onChange={(e) => edit(l.id, { on: e.target.checked })} className="h-5 w-5 accent-[#660000]" aria-label={`Show ${l.kind === "ai" ? l.name : l.text}`} />Show</label></div>
                {pick === l.id && <div className="grid gap-3 px-2 pb-2 pt-3">
                  {l.kind === "text" && <><input className="input" value={l.text} maxLength={80} aria-label="Your words" onChange={(e) => edit(l.id, { text: e.target.value }, false)} /><div className="flex gap-2" role="group" aria-label="Colour">{COLOURS.map((c) => <button key={c} aria-label={c} aria-pressed={l.color === c} onClick={() => edit(l.id, { color: c })} className="h-9 w-9 rounded-full border border-line aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:ring-offset-2" style={{ background: c }} />)}</div><label className="flex items-center gap-3 text-sm">Size<input type="range" min={3} max={24} step={0.5} value={l.size} onChange={(e) => edit(l.id, { size: Number(e.target.value) }, false)} className={slider} /></label></>}
                  <label className="flex items-center gap-3 text-sm">Strength<input type="range" min={0} max={1} step={0.05} value={l.opacity} onChange={(e) => edit(l.id, { opacity: Number(e.target.value) }, false)} className={slider} /></label>
                  <div className="flex gap-5 text-sm"><button className="link min-h-9 disabled:opacity-40" disabled={i === layers.length - 1} onClick={() => move(l.id, 1)}>Bring forward</button><button className="link min-h-9 disabled:opacity-40" disabled={!i} onClick={() => move(l.id, -1)}>Send back</button><button className="min-h-9 text-[#b3261e] underline underline-offset-3" onClick={() => { change((d) => ({ ...d, layers: d.layers.filter((x) => x.id !== l.id) })); setPick(""); }}>Remove</button></div>
                </div>}
              </li>).reverse()}
              <li className="flex min-h-16 items-center gap-3 rounded-2xl bg-cream p-2"><Pic src={look.image_url} className="h-12 w-10 rounded-xl" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{look.title}</span><span className="block text-[.8rem] text-muted">Your look</span></span><Icon name="lock" size={18} className="mr-3 text-muted" /></li>
            </ul>
            <button className="cta mt-3 w-full !bg-cream" disabled={!design || layers.length > 19} onClick={addText}><Icon name="plus" className="text-brand" />Add words</button>
          </section>

          <section className="card grid gap-3 !rounded-[2rem] p-5"><h2 className="text-xl">Light and colour</h2>{([["light", "Light"], ["contrast", "Contrast"], ["colour", "Colour"]] as const).map(([k, t]) => <label key={k} className="grid grid-cols-[5rem_1fr] items-center text-sm">{t}<input type="range" min={50} max={150} value={tune[k]} disabled={!design} onChange={(e) => change((d) => ({ ...d, tune: { ...d.tune, [k]: Number(e.target.value) } }), false)} className={slider} /></label>)}<button className="link min-h-9 justify-self-start text-sm" onClick={() => change((d) => ({ ...d, tune: PLAIN.tune }))}>Reset</button></section>
        </div>
      </div>
    </>
  );
}
