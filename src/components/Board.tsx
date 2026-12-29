"use client";
import { useMemo, useRef, useState } from "react";
import type { Piece } from "@/lib/closet";
import { isClothing, KIND, KIND_PLURAL } from "@/lib/kinds";
import { rupees } from "./client";
import { Bar, Pic } from "./shop";
import { Icon } from "./ui";

const STEP = 92;
/** One rail of the board: the pieces of one kind stand in an arc, and the one in the middle is worn. The first place is "nothing". */
function Rail({ kind, pieces, at, setAt }: { kind: string; pieces: Piece[]; at: number; setAt: (n: number) => void }) {
  const from = useRef<number | null>(null), moved = useRef(false), [drag, setDrag] = useState(0);
  const last = pieces.length, to = (n: number) => setAt(Math.max(0, Math.min(last, n))), pos = Math.max(-0.4, Math.min(last + 0.4, at - drag / STEP)), now = at ? pieces[at - 1] : null;
  const end = () => { if (from.current === null) return; from.current = null; to(Math.round(at - drag / STEP)); setDrag(0); };
  return (
    <section aria-label={KIND_PLURAL[kind]} className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 px-1"><h2 className="text-base">{KIND_PLURAL[kind]}</h2><p className="truncate text-sm text-muted" aria-live="polite">{now ? `${now.title}${now.price != null ? ` · ${rupees(now.price)}` : ""}` : "None"}</p></div>
      <div className="relative h-48 touch-pan-y select-none overflow-hidden [perspective:900px]" role="group" tabIndex={0} aria-label={`Choose ${KIND_PLURAL[kind].toLowerCase()}. Use the arrow keys.`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") to(at - 1); if (e.key === "ArrowRight") to(at + 1); }}
        onPointerDown={(e) => { if (e.button) return; from.current = e.clientX; moved.current = false; }}
        onPointerMove={(e) => { if (from.current === null) return; const d = e.clientX - from.current; if (Math.abs(d) > 6 && !moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); } if (moved.current) setDrag(d); }}
        onPointerUp={end} onPointerCancel={end} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}>
        {Array.from({ length: last + 1 }, (_, i) => {
          const off = i - pos, far = Math.abs(off), p = i ? pieces[i - 1] : null;
          if (far > 3.3) return null;
          return <button key={p?.id ?? "none"} onClick={() => to(i)} aria-pressed={i === at} aria-label={p ? p.title : `No ${KIND[kind].toLowerCase()}`} tabIndex={-1}
            className={`absolute left-1/2 top-3 h-40 w-[7.5rem] overflow-hidden rounded-3xl bg-white ${drag ? "" : "transition-[transform,opacity] duration-300"} ${i === at && !drag ? "shadow-lift ring-2 ring-brand" : "shadow-soft"}`}
            style={{ transform: `translateX(calc(-50% + ${off * 5.6}rem)) translateZ(${-far * 80}px) rotateY(${Math.max(-58, Math.min(58, -off * 36))}deg)`, zIndex: 100 - Math.round(far * 10), opacity: 1 - Math.min(0.65, far * 0.2) }}>
            {p ? <Pic src={p.image} className="pointer-events-none h-full w-full" /> : <span className="grid h-full place-items-center gap-1 bg-blush/40 text-sm text-muted">None</span>}
          </button>;
        })}
        <button className="round absolute left-1 top-1/2 z-[200] -translate-y-1/2 max-lg:hidden" aria-label="Previous" disabled={!at} onClick={() => to(at - 1)}><Icon name="chevron" className="rotate-180" /></button>
        <button className="round absolute right-1 top-1/2 z-[200] -translate-y-1/2 max-lg:hidden" aria-label="Next" disabled={at >= last} onClick={() => to(at + 1)}><Icon name="chevron" /></button>
      </div>
    </section>
  );
}

/**
 * The styling board. Each kind of piece has its own rail, in the order they sit on the body; whatever is in the middle of each
 * rail is worn together in one picture, for one try-on.
 */
export function Board({ mine, all, photo, busy, left, signedIn, onTry, onPhotos, onBack, onBrowse }: { mine: Piece[]; all: Piece[]; photo: string | null; busy: boolean; left: number; signedIn: boolean; onTry: (p: Piece[]) => void; onPhotos: () => void; onBack: () => void; onBrowse: () => void }) {
  // The shopper's own pieces come first on every rail.
  const by = useMemo(() => { const m: Record<string, Piece[]> = {}, seen = new Set<string>(); for (const p of [...mine, ...all]) if (!seen.has(p.id)) { seen.add(p.id); (m[p.category] ??= []).push(p); } return m; }, [mine, all]);
  const [split, setSplit] = useState(false), [at, setAt] = useState<Record<string, number>>({});
  const canSplit = !!by.top?.length || !!by.bottom?.length, rails = ["jewel", ...(split ? ["top", "bottom"] : ["full"]), "shoes", "extra"];
  const place = (k: string) => at[k] ?? (k === (split ? "top" : "full") && by[k]?.length ? 1 : 0);
  const chosen = rails.map((k) => by[k]?.[place(k) - 1]).filter((p) => !!p), total = chosen.reduce((s, p) => s + (p.price ?? 0), 0), missing = rails.filter((k) => !by[k]?.length && !isClothing(k));
  const panel = (
    <>
      <div className="flex items-center gap-3">
        <button onClick={onPhotos} aria-label="Your photos" className="round !h-14 !w-14 overflow-hidden border-2 border-white">{photo ? <Pic src={photo} className="h-full w-full" /> : <Icon name="person" />}</button>
        <ul className="flex min-w-0 flex-1 -space-x-3" aria-label="Chosen pieces">{chosen.map((p) => <li key={p.id} className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-white bg-blush shadow-soft"><Pic src={p.image} alt={p.title} className="h-full w-full" /></li>)}</ul>
        {total > 0 && <p className="text-right text-sm text-muted">Together<br /><span className="display text-base font-semibold text-ink">{rupees(total)}</span></p>}
      </div>
      <button className="cta cta-main mt-3 w-full" disabled={!chosen.length || busy} onClick={() => onTry(chosen)}><Icon name="sparkle" size={20} />{busy ? "Dressing you…" : chosen.length > 1 ? `Try on all ${chosen.length} together` : "Try it on"}</button>
      <p className="mt-2 text-center text-sm text-muted">{chosen.length > 1 ? "The whole look counts as one try-on." : "Pick more than one piece and they are worn together."}{signedIn && ` ${left} left today.`}</p>
    </>
  );
  return (
    <>
      <Bar title="Style a look" onBack={onBack} />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
        <div className="grid min-w-0 gap-2 pb-52 lg:pb-0">
          {canSplit && <div className="mb-2 flex justify-self-start rounded-full bg-white p-1 shadow-soft" role="group" aria-label="What to wear">{[[false, "Full outfit"], [true, "Top and bottom"]].map(([v, t]) => <button key={String(v)} aria-pressed={split === v} onClick={() => setSplit(v as boolean)} className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${split === v ? "bg-brand text-white" : "text-muted hover:text-ink"}`}>{t}</button>)}</div>}
          {rails.filter((k) => by[k]?.length).map((k) => <Rail key={k} kind={k} pieces={by[k]} at={place(k)} setAt={(n) => setAt((c) => ({ ...c, [k]: n }))} />)}
          {!rails.some((k) => by[k]?.length) && <p className="card p-6 text-center text-muted">Nothing to style yet. <button className="link" onClick={onBrowse}>Browse the clothes</button></p>}
          {missing.length > 0 && <p className="px-1 text-sm text-muted">No {missing.map((k) => KIND_PLURAL[k].toLowerCase()).join(" or ")} here yet. They get their own rail as soon as sellers add them.</p>}
        </div>
        <aside className="card fixed inset-x-4 bottom-28 z-20 !rounded-[2rem] p-4 shadow-lift lg:sticky lg:inset-auto lg:top-9 lg:p-5">{panel}</aside>
      </div>
    </>
  );
}
