"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Piece } from "@/lib/closet";
import { MAX_PIECES, SPOT, spotsOf, waysOf, wearWith } from "@/lib/kinds";
import { rupees } from "./client";
import { Pic, Title, type Go, type SavedLook } from "./shop";
import { Icon } from "./ui";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

/** Jewellery stands on its shelf from head to foot, and dupattas come before the other extras. */
const DOWN = ["forehead", "hair", "ears", "nose", "neck", "wrist", "fingers", "ankles", "jewel", "drape", "bag", "waist", "watch", "eyes", "head", "extra"];
const small = (p: Piece) => p.category === "jewel" || p.category === "extra";

/** The chosen pieces laid on the photo, free and on this device, so the shopper sees the whole look before using a try-on. */
function usePreview(photo: string | null, worn: Piece[]) {
  const [made, setMade] = useState<{ key: string; url: string | null } | null>(null), key = photo && worn.length ? [photo, ...worn.map((p) => `${p.id}:${p.way ?? ""}`)].join() : "";
  const latest = useRef(worn); useEffect(() => { latest.current = worn; });
  useEffect(() => {
    if (!key || !photo) return;
    let on = true;
    const t = setTimeout(async () => {
      const b = await import("./vision").then((v) => v.dressUp(photo, latest.current)).catch((e) => { console.warn("preview", e); return null; });
      if (on) setMade({ key, url: b && URL.createObjectURL(b) });
    }, 150);
    return () => { on = false; clearTimeout(t); };
  }, [key, photo]);
  useEffect(() => () => { if (made?.url) URL.revokeObjectURL(made.url); }, [made]);
  return { url: key ? made?.url ?? null : null, working: !!key && made?.key !== key, failed: !!key && made?.key === key && !made.url };
}

type ShelfProps = { name: string; /** For the narrow sides on a phone. */ short?: string; pieces: Piece[]; across?: boolean; worn: Piece[]; empty: string; className?: string; tilt?: string; onTap: (p: Piece, card: HTMLElement) => void; onDrop: (p: Piece) => void; over: (x: number, y: number) => boolean; onOver: (on: boolean) => void };
/** Pieces of one kind beside the mirror. The shelf scrolls one way; pulling a piece the other way takes it off the shelf. */
function Shelf({ name, short, pieces, across = false, worn, empty, className = "", tilt, onTap, onDrop, over, onOver }: ShelfProps) {
  const held = useRef<{ p: Piece; x: number; y: number; ghost: HTMLImageElement | null } | null>(null), pulled = useRef(false);
  const end = (e: React.PointerEvent, drop: boolean) => {
    const h = held.current; held.current = null; if (!h?.ghost) return;
    h.ghost.remove(); onOver(false);
    if (drop && over(e.clientX, e.clientY)) onDrop(h.p);
  };
  return (
    <section aria-label={name} className={`flex min-h-0 min-w-0 flex-col ${className}`} style={{ transform: tilt }}>
      <h2 className="truncate px-1 pb-1 text-center text-xs text-blush lg:text-sm">{short ? <><span className="lg:hidden">{short}</span><span className="max-lg:hidden">{name}</span></> : name}</h2>
      {pieces.length ? <ul className={`no-bar min-h-0 flex-1 gap-2 overscroll-contain p-1 ${across ? "flex overflow-x-auto [&>:first-child]:ml-auto [&>:last-child]:mr-auto" : "grid auto-rows-max content-start overflow-y-auto lg:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]"}`}>
        {pieces.map((p) => { const on = worn.some((x) => x.id === p.id); return (
          <li key={p.id} className="shrink-0">
            <button aria-pressed={on} aria-label={`${p.title}${p.price != null ? `, ${rupees(p.price)}` : ""}`} title={p.title}
              className={`relative block cursor-grab select-none overflow-hidden rounded-2xl bg-blush transition-transform duration-200 hover:scale-105 ${across ? "h-16 w-16 touch-pan-x lg:h-[4.5rem] lg:w-[4.5rem]" : "aspect-[3/4] w-full touch-pan-y"} ${on ? "ring-3 ring-brass" : ""}`}
              onDragStart={(e) => e.preventDefault()}
              onPointerDown={(e) => { pulled.current = false; if (e.button) return; held.current = { p, x: e.clientX, y: e.clientY, ghost: null }; e.currentTarget.setPointerCapture(e.pointerId); /* From the first press, so a quick flick is not lost. */ }}
              onPointerMove={(e) => {
                const h = held.current; if (!h) return;
                if (!h.ghost) {
                  if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 8) return;
                  const r = e.currentTarget.getBoundingClientRect(), g = new Image(); g.src = p.image; g.alt = "";
                  g.style.cssText = `position:fixed;left:0;top:0;z-index:60;width:${Math.max(96, r.width)}px;aspect-ratio:3/4;object-fit:cover;object-position:top;border-radius:1rem;pointer-events:none;box-shadow:0 18px 40px rgb(0 0 0/.45)`;
                  document.body.append(g); h.ghost = g; pulled.current = true;
                }
                h.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%) rotate(${Math.max(-12, Math.min(12, (e.clientX - h.x) / 14))}deg)`;
                onOver(over(e.clientX, e.clientY));
              }}
              onPointerUp={(e) => end(e, true)} onPointerCancel={(e) => end(e, false)}
              onClick={(e) => { if (pulled.current) { pulled.current = false; return; } onTap(p, e.currentTarget); }}>
              <Pic src={p.image} className="pointer-events-none h-full w-full" />
              {small(p) && <span className="absolute inset-x-0 bottom-0 truncate bg-night/75 px-1 text-center text-[.65rem] leading-4 text-white">{spotsOf(p).map((s) => SPOT[s]).join(", ")}</span>}
              {on && <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-brass text-night"><Icon name="check" size={16} /></span>}
            </button>
          </li>); })}
      </ul> : <p className={`grid flex-1 place-items-center rounded-2xl border border-dashed border-white/25 p-2 text-center text-xs text-white/75 ${across ? "min-h-11" : ""}`}>{empty}</p>}
    </section>
  );
}

type Props = { mine: Piece[]; all: Piece[]; worn: Piece[]; setWorn: React.Dispatch<React.SetStateAction<Piece[]>>; adding: boolean; before: string | null; done: SavedLook | null; busy: boolean; calm: boolean; photo: string | null; cancel: React.ReactNode; onTry: (p: Piece | Piece[], onLook?: boolean) => void; /** The pieces changed, so the finished look no longer matches them. */ onChange: () => void; onPhotos: () => void; go: Go };
/**
 * The dressing room: the mirror in the middle, with jewellery above it, scarves and extras on the left, clothes on the right
 * and shoes below. Pieces are tapped or dragged onto the glass, one for each place on the body, and laid on the photo as a free
 * preview. Everything chosen is then drawn together in one picture, for one try-on.
 */
export function Mirror({ mine, all, worn, setWorn, adding, before, done, busy, calm, photo, cancel, onTry, onChange, onPhotos, go }: Props) {
  const glass = useRef<HTMLDivElement>(null), [glow, setGlow] = useState(false), [full, setFull] = useState(false);
  // The shopper's own pieces come first on every shelf, and dupattas and scarves before the other extras.
  const by = useMemo(() => {
    const m: Record<string, Piece[]> = {}, seen = new Set<string>();
    for (const p of [...mine, ...all]) if (!seen.has(p.id)) { seen.add(p.id); (m[p.category] ??= []).push(p); }
    const down = (p: Piece) => DOWN.indexOf(spotsOf(p)[0]); for (const k of ["jewel", "extra"]) m[k]?.sort((a, b) => down(a) - down(b));
    return m;
  }, [mine, all]);
  const chosen = worn, preview = usePreview(before, worn);
  const change = (next: Piece[]) => { setFull(false); setWorn(next); onChange(); };
  const wear = (p: Piece) => { if (busy) return; const next = wearWith(worn, p); if (next) change(next); else setFull(true); }, takeOff = (p: Piece) => { if (!busy) change(worn.filter((x) => x.id !== p.id)); };
  const tap = (p: Piece, card: HTMLElement) => {
    if (chosen.some((x) => x.id === p.id)) { takeOff(p); return; }
    wear(p);
    if (busy || calm || !glass.current) return;
    const a = card.getBoundingClientRect(), b = glass.current.getBoundingClientRect(), g = card.querySelector("img")!.cloneNode() as HTMLImageElement;
    g.style.cssText = `position:fixed;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;z-index:60;border-radius:1rem;pointer-events:none`;
    document.body.append(g);
    g.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(1.25)`, opacity: 0 }], { duration: 480, easing: "cubic-bezier(.2,.7,.2,1)" }).finished.finally(() => g.remove());
  };
  const over = (x: number, y: number) => { const r = glass.current?.getBoundingClientRect(); return !!r && x > r.left && x < r.right && y > r.top && y < r.bottom; };
  const shelf = { worn: chosen, onTap: tap, onDrop: wear, over, onOver: setGlow };
  const clothes = ([["top", "Tops"], ["bottom", "Bottoms"], ["full", "Outfits"]] as const).filter(([k]) => by[k]?.length), total = chosen.reduce((s, p) => s + (p.price ?? 0), 0), one = chosen.length === 1 ? chosen[0] : null, asks = chosen.filter((p) => waysOf(p).length);
  return (
    <>
      <div className="contents lg:flex lg:items-center lg:gap-6">
      <Title over="Tap or drag pieces onto the mirror" action={<button onClick={onPhotos} aria-label="Your photos" className="round !h-12 !w-12 overflow-hidden border-2 border-white">{photo ? <Pic src={photo} className="h-full w-full" /> : <Icon name="person" />}</button>}>Mirror</Title>
      <section aria-label="Chosen pieces" className="card order-last mt-3 flex min-h-[4.5rem] shrink-0 items-center gap-3 !rounded-[2rem] p-3 lg:order-none lg:mb-4 lg:mt-0 lg:ml-auto lg:w-[34rem]">
        {chosen.length > 0 && <ul className={`no-bar flex min-w-0 shrink-0 overflow-x-auto max-sm:max-w-[6.75rem] sm:max-w-[15rem] ${chosen.length > 4 ? "-space-x-7" : "-space-x-6 sm:-space-x-3"}`}>{chosen.map((p) => <li key={p.id}><button onClick={() => takeOff(p)} aria-label={`Take off ${p.title}`} title={`Take off ${p.title}`} className="block h-11 w-11 overflow-hidden rounded-full border-2 border-white bg-blush"><Pic src={p.image} className="h-full w-full" /></button></li>)}</ul>}
        <div className="min-w-0 flex-1" aria-live="polite">{one ? <button className="block w-full text-left" onClick={() => go("piece", one.id)}><span className="display block truncate font-semibold">{one.title}</span><span className="block truncate text-sm text-muted">{one.brand}{one.price != null && ` • ${rupees(one.price)}`}{one.size && ` • Size ${one.size.size}`}</span></button>
          : chosen.length ? <><span className="display block font-semibold max-sm:text-sm">{total > 0 ? rupees(total) : `${chosen.length} pieces`}</span><span className="block truncate text-sm text-muted max-sm:hidden">{chosen.length} pieces, one try-on</span></> : <p className="px-2 text-sm text-muted">Pick pieces from any side. They are worn together, for one try-on.</p>}</div>
        {chosen.length > 0 && <button className="btn shrink-0 !px-4 sm:!px-5" disabled={busy} onClick={() => onTry(chosen.length > 1 ? chosen : chosen[0], adding)}><Icon name="sparkle" size={18} className="max-sm:hidden" />{adding ? (chosen.length > 1 ? `Add all ${chosen.length}` : "Add to look") : chosen.length > 1 ? `Try all ${chosen.length}` : "Try it on"}</button>}
      </section>
      </div>
      {full && <p role="status" className="order-last mt-2 shrink-0 rounded-2xl bg-white px-4 py-2 text-sm shadow-soft lg:order-none lg:mb-3 lg:mt-0">One look holds up to {MAX_PIECES} pieces. Take something off to add this.</p>}
      {asks.length > 0 && <ul aria-label="How to wear them" className="no-bar order-last mt-2 flex shrink-0 gap-2 overflow-x-auto pb-1 lg:order-none lg:mb-3 lg:mt-0 lg:[&>:first-child]:ml-auto">{asks.map((p) => <li key={p.id} className="shrink-0"><label className="flex min-h-11 items-center gap-2 rounded-full bg-white pl-4 pr-2 text-sm shadow-soft"><span className="text-muted">{SPOT[spotsOf(p)[0]]}</span><select className="min-h-9 cursor-pointer rounded-full bg-cream px-3 font-medium" disabled={busy} value={p.way ?? ""} onChange={(e) => change(worn.map((x) => (x.id === p.id ? { ...x, way: e.target.value || undefined } : x)))}>{waysOf(p).map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></label></li>)}</ul>}
      <div className="grid min-h-0 flex-1 grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] grid-rows-[auto_minmax(0,1fr)_auto] on-dark gap-2 overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_50%_45%,#6d2226,#2b0b0e_70%)] p-2.5 shadow-lift [grid-template-areas:'jewel_jewel_jewel'_'extra_glass_clothes'_'shoes_shoes_shoes'] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-x-5 lg:p-4 lg:[grid-template-areas:'extra_jewel_clothes'_'extra_glass_clothes'_'extra_shoes_clothes']">
        <Shelf {...shelf} across name="Jewellery" pieces={by.jewel ?? []} empty="No jewellery here yet" className="[grid-area:jewel]" />
        <Shelf {...shelf} name="Dupattas, scarves & more" short="Dupattas" pieces={by.extra ?? []} empty="No dupattas or scarves here yet" className="[grid-area:extra]" tilt="perspective(900px) rotateY(9deg)" />
        <div ref={glass} className="relative min-h-0 min-w-0 [grid-area:glass]">
          <div className="absolute inset-0"><Scene before={preview.url ?? before} after={done?.image_url ?? null} busy={busy} calm={calm} glow={glow} /></div>
          {!busy && !done && chosen.length > 0 && before && <p role="status" className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-2 lg:bottom-4"><span className="glass px-2.5 py-1 text-center text-[.65rem] lg:text-xs">{preview.working ? "Laying it out…" : preview.failed ? "No preview for this photo. Try-on still works." : "Free preview"}</span></p>}
          <div className="pointer-events-none absolute inset-0 grid content-end justify-items-center gap-2 pb-5 text-center">
            {busy ? <>{cancel}<p role="status" className="glass flex items-center gap-2 px-4 py-2 text-sm font-medium"><Icon name="sparkle" size={18} />Dressing you…</p></> : done ? <button className="btn rise pointer-events-auto !px-4" onClick={() => go("look", done.id)}>Open this look</button> : !before && <button className="btn rise pointer-events-auto !px-4" onClick={onPhotos}>Add your photo</button>}
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-2 [grid-area:clothes]" style={{ transform: "perspective(900px) rotateY(-9deg)" }}>
          {clothes.map(([k, name]) => <Shelf key={k} {...shelf} name={name} pieces={by[k]} empty="" className="flex-1" />)}
          {!clothes.length && <Shelf {...shelf} name="Clothes" pieces={[]} empty="No clothes here yet" className="flex-1" />}
        </div>
        <Shelf {...shelf} across name="Shoes & sandals" pieces={by.shoes ?? []} empty="No shoes or sandals here yet" className="[grid-area:shoes]" />
      </div>
    </>
  );
}
