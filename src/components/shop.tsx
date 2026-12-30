"use client";
import { KIND, KIND_PLURAL } from "@/lib/kinds";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Measurements } from "@/db/schema";
import type { Piece } from "@/lib/closet";
import { api, message, rupees } from "./client";
import { Compare } from "./look";
import { copy, ShareSheet } from "./Share";
import { Alert, Icon } from "./ui";

export type SavedLook = { id: string; image_url: string; saved: boolean; edited: boolean; share: string | null; title: string; brand: string; garment: string; buy: boolean; photo: string | null; items: { id: string; title: string; category: string; image: string; price: number | null; buy: boolean }[] };
export type View = "home" | "closet" | "mirror" | "looks" | "profile" | "piece" | "look" | "studio" | "stylist" | "style";
export type Go = (view: View, id?: string) => void;
export { KIND };

// eslint-disable-next-line @next/next/no-img-element -- private links and small files, nothing for the image optimiser to do
export const Pic = ({ src, alt = "", className = "", style }: { src: string; alt?: string; className?: string; style?: React.CSSProperties }) => <img src={src} alt={alt} loading="lazy" className={`bg-blush/50 object-cover object-top ${className}`} style={style} />;
export const Tag = ({ children }: { children: React.ReactNode }) => <span className="glass px-3 py-1 text-[.8rem] font-medium">{children}</span>;
const Row = ({ title, more, children }: { title: string; more?: React.ReactNode; children: React.ReactNode }) => <section className="min-w-0"><div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-lg">{title}</h2>{more}</div>{children}</section>;
const TextButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <button onClick={onClick} className="-my-2 min-h-11 px-1 text-sm font-medium text-brand hover:underline">{children}</button>;

/** Back, a title in the middle, and one action on the right. */
export const Bar = ({ title, onBack, children }: { title: string; onBack: () => void; children?: React.ReactNode }) => (
  <header className="mb-4 grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-3"><button className="round" onClick={onBack} aria-label="Back"><Icon name="back" /></button><p className="display truncate text-center text-lg font-semibold">{title}</p>{children ?? <span />}</header>
);
export const Title = ({ over, children, action }: { over?: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <header className="mb-5 flex items-center justify-between gap-4"><div className="min-w-0">{over && <p className="text-sm text-muted">{over}</p>}<h1 className="truncate text-[1.75rem] font-bold lg:text-4xl">{children}</h1></div>{action}</header>
);

/** Cards lean towards the mouse. Touch screens keep them flat, so scrolling stays smooth. */
const lean = {
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return; const t = e.currentTarget, r = t.getBoundingClientRect(); t.style.transform = `perspective(700px) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 9}deg) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 9}deg)`; },
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => { e.currentTarget.style.transform = ""; },
};
/** Pieces the shopper threw out of the deck. Kept on this device, so they do not come round again. */
const BIN = "mk_bin", binned = new Set<() => void>();
const readBin = () => { try { return localStorage.getItem(BIN) ?? ""; } catch { return ""; } };
const writeBin = (ids: string[]) => { try { localStorage.setItem(BIN, ids.slice(-400).join(",")); } catch { /* private mode: the bin lasts until the page is closed */ } binned.forEach((f) => f()); };
const watchBin = (f: () => void) => { binned.add(f); return () => { binned.delete(f); }; };

/** A stack of cards to sort through: swipe right to keep a piece in your wardrobe, left to throw it in the bin. */
function Deck({ pieces, at, likes, onKeep, onOpen, onTry }: { pieces: Piece[]; at: number; likes: Set<string>; onKeep: (p: Piece) => void; onOpen: (p: Piece) => void; onTry: (p: Piece) => void }) {
  const from = useRef<number | null>(null), moved = useRef(false), [x, setX] = useState(0), [held, setHeld] = useState(false), [seen, setSeen] = useState<string[]>([]);
  const raw = useSyncExternalStore(watchBin, readBin, () => ""), bin = useMemo(() => raw.split(",").filter(Boolean), [raw]);
  const rest = useMemo(() => { const n = pieces.length, out = new Set([...bin, ...seen]); return [...pieces.slice(at % n), ...pieces.slice(0, at % n)].filter((p) => !out.has(p.id) && !likes.has(p.id)); }, [pieces, at, bin, seen, likes]);
  const p = rest[0], next = rest[1];
  const sort = (keep: boolean) => { if (!p) return; setHeld(false); setX(keep ? 700 : -700); setTimeout(() => { setHeld(true); setX(0); if (keep) { onKeep(p); setSeen((c) => [...c, p.id]); } else writeBin([...bin, p.id]); requestAnimationFrame(() => setHeld(false)); }, 220); };
  const end = () => { if (from.current === null) return; from.current = null; if (Math.abs(x) > 80) sort(x > 0); else { setHeld(false); setX(0); } };
  if (!p) return <div className="card grid justify-items-center gap-3 !rounded-[2rem] p-8 text-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-blush text-brand"><Icon name="check" size={32} /></span><p className="display text-lg font-semibold">You have sorted everything</p><p className="text-sm text-muted">New pieces show up here as sellers add them.</p>{(bin.length > 0 || seen.length > 0) && <button className="cta w-full !bg-cream" onClick={() => { writeBin([]); setSeen([]); }}>Empty the bin and start again</button>}</div>;
  return (
    <div className="relative">
      {next && <Pic src={next.image} className="absolute inset-x-0 top-0 aspect-[4/5] w-full rounded-[2rem] transition-transform duration-200" style={{ transform: `scale(${0.93 + Math.min(1, Math.abs(x) / 300) * 0.07}) translateY(${x ? 0 : 14}px)` }} />}
      <div className={`relative touch-pan-y select-none overflow-hidden rounded-[2rem] bg-blush shadow-lift ${held ? "" : "transition-transform duration-200"}`} style={{ transform: `translateX(${x}px) rotate(${x / 28}deg)` }}
        onPointerDown={(e) => { if (e.button) return; from.current = e.clientX; moved.current = false; setHeld(true); }}
        onPointerMove={(e) => { if (from.current === null) return; const d = e.clientX - from.current; if (Math.abs(d) > 6 && !moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); } if (moved.current) setX(d); }}
        onPointerUp={end} onPointerCancel={end} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}>
        <button onClick={() => onOpen(p)} aria-label={`See ${p.title}`} className="block w-full"><Pic src={p.image} className="aspect-[4/5] w-full" /></button>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 via-50% to-transparent" />
        <span aria-hidden className="pointer-events-none absolute left-5 top-5 -rotate-12 rounded-2xl border-[3px] border-white bg-brand px-4 py-1.5 text-lg font-bold uppercase tracking-wide text-white" style={{ opacity: Math.max(0, Math.min(1, (x - 20) / 70)) }}>Wardrobe</span>
        <span aria-hidden className="pointer-events-none absolute right-5 top-5 rotate-12 rounded-2xl border-[3px] border-white bg-night px-4 py-1.5 text-lg font-bold uppercase tracking-wide text-white" style={{ opacity: Math.max(0, Math.min(1, (-x - 20) / 70)) }}>Bin</span>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 text-white">
          <div className="min-w-0"><Tag>{KIND[p.category] ?? "New in"}</Tag><p className="display mt-3 line-clamp-2 text-xl leading-snug">{p.title}</p><p className="mt-1 text-sm text-white/85">{p.brand}{p.price != null && ` · ${rupees(p.price)}`}</p></div>
          <button onClick={() => onTry(p)} aria-label={`Try on ${p.title}`} className="pointer-events-auto grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lg transition hover:bg-brand-dark active:scale-95"><Icon name="style" /></button>
        </div>
      </div>
      <div className="mt-5 flex items-center justify-center gap-5">
        <button onClick={() => sort(false)} aria-label={`Throw ${p.title} in the bin`} className="round !h-14 !w-14 text-2xl text-muted">✕</button>
        <p className="text-center text-sm text-muted">Swipe left to bin,<br />right to keep</p>
        <button onClick={() => sort(true)} aria-label={`Keep ${p.title} in my wardrobe`} className="round !h-14 !w-14 !bg-brand !text-white"><Icon name="heart" /></button>
      </div>
      {bin.length > 0 && <p className="mt-2 text-center text-sm text-muted">{bin.length} in the bin · <button className="link" onClick={() => writeBin([])}>Empty the bin</button></p>}
    </div>
  );
}

const hour = () => { const h = new Date().getHours(); return h < 12 ? "Good morning," : h < 17 ? "Good afternoon," : "Good evening,"; };
type CardActions = { likes: Set<string>; onLike: (p: Piece) => void; onTry: (p: Piece) => void; go: Go };
/** One thing for sale: picture, price, and the two things a shopper does next. */
function ShopCard({ p, look, mine, likes, onLike, onTry, go }: CardActions & { p: Piece; look?: SavedLook; mine?: boolean }) {
  const liked = likes.has(p.id), badge = look ? "On you" : p.featured && !mine ? "Featured" : "";
  return (
    <article className="card relative flex h-full flex-col !rounded-[1.75rem] p-2.5 transition duration-150 hover:shadow-lift" {...lean}>
      <button onClick={() => (look ? go("look", look.id) : go("piece", p.id))} className="block w-full text-left">
        <Pic src={look?.image_url ?? p.image} className="aspect-[4/5] w-full rounded-[1.35rem]" />
        <span className="mt-2.5 block px-1 text-lg font-bold leading-tight">{p.price != null ? rupees(p.price) : <span className="text-base font-medium text-muted">Price in store</span>}</span>
        <span className="mt-0.5 line-clamp-2 min-h-[2.5em] px-1 text-sm leading-tight">{p.title}</span>
        <span className="mt-1 block truncate px-1 text-[.8rem] text-muted">{p.brand}{p.size && ` • Size ${p.size.size}`}</span>
      </button>
      {badge && <span className="glass pointer-events-none absolute left-4 top-4 px-3 py-1 text-[.75rem] font-medium">{badge}</span>}
      {mine ? <button onClick={() => onLike(p)} aria-label={`Remove ${p.title} from my wardrobe`} title="Remove from my wardrobe" className="glass absolute right-4 top-4 grid h-11 w-11 place-items-center text-lg text-white transition active:scale-90">✕</button>
        : <button onClick={() => onLike(p)} aria-pressed={liked} aria-label={liked ? `Remove ${p.title} from my wardrobe` : `Add ${p.title} to my wardrobe`} className={`absolute right-4 top-4 grid h-11 w-11 place-items-center transition active:scale-90 ${liked ? "rounded-full bg-brand shadow-lg" : "glass"}`}><Icon key={String(liked)} name={liked ? "heart" : "heart-outline"} size={20} className={`text-white ${liked ? "pop" : ""}`} /></button>}
      <div className="mt-auto grid auto-cols-fr grid-flow-col gap-2 pt-2.5">
        <button onClick={() => onTry(p)} aria-label={`Try on ${p.title}`} className={`${ACT} bg-blush/70 text-brand-dark hover:bg-blush`}>Try on</button>
        {p.buy && <a href={`/go/${p.id}`} target="_blank" rel="noopener" aria-label={`Buy ${p.title}`} className={`${ACT} bg-brand text-white hover:bg-brand-dark`}>Buy</a>}
      </div>
    </article>
  );
}
const ACT = "grid min-h-11 place-items-center rounded-2xl px-2 text-sm font-semibold transition active:scale-95";
/** A row to swipe through on a phone, a grid on a computer. */
const Strip = ({ pieces, ...act }: CardActions & { pieces: Piece[] }) => (
  <ul className="no-bar -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0 xl:grid-cols-6">
    {pieces.slice(0, 12).map((p, i) => <li key={p.id} className={`w-44 shrink-0 snap-start lg:w-auto ${i > 7 ? "lg:hidden xl:block" : ""}`}><ShopCard p={p} {...act} /></li>)}
  </ul>
);
/** What to open the full list with: words, a kind, a shop, a highest price, or only the shopper's own pieces. */
export type Aisle = { q?: string; kind?: string; brand?: string; cap?: number; only?: boolean };
export const CAPS = [1000, 2000, 3500, 5000, 10000];

export function Home({ name, pieces, looks, liked, start, photo, left, signedIn, onShop, onPhotos, onAsk, ...act }: CardActions & { name: string | null; pieces: Piece[]; looks: SavedLook[]; liked: Piece[]; start: number; photo: string | null; left: number; signedIn: boolean; onShop: (a: Aisle) => void; onPhotos: () => void; onAsk: (q: string) => void }) {
  const { likes, onLike, onTry, go } = act, [at, setAt] = useState(start), hello = useSyncExternalStore(() => () => {}, hour, () => "Welcome,");
  const aisles = useMemo(() => {
    const priced = pieces.filter((p) => p.price != null), shops = new Map<string, { slug: string; name: string; image: string; n: number }>();
    for (const p of pieces) { const s = shops.get(p.brandSlug); if (s) s.n++; else shops.set(p.brandSlug, { slug: p.brandSlug, name: p.brand, image: p.image, n: 1 }); }
    return {
      kinds: Object.entries(KIND_PLURAL).flatMap(([kind, text]) => { const p = pieces.find((x) => x.category === kind); return p ? [{ kind, text, image: p.image }] : []; }),
      caps: CAPS.filter((c) => priced.some((p) => p.price! <= c)).slice(0, 4), shops: [...shops.values()],
      featured: pieces.filter((p) => p.featured), fresh: pieces.filter((p) => !p.featured), low: [...priced].sort((a, b) => a.price! - b.price!),
    };
  }, [pieces]);
  const all = (a: Aisle) => <TextButton onClick={() => onShop(a)}>See all</TextButton>;
  return (
    <>
      <header className="mb-4 flex items-center justify-between gap-4">
        <div className="min-w-0"><p className="truncate text-sm text-muted">{hello} {name ?? "welcome in"}</p><h1 className="truncate text-3xl font-bold lg:text-4xl">Shop</h1></div>
        <button onClick={onPhotos} aria-label="Your photos" className="round !h-12 !w-12 overflow-hidden border-2 border-white">{photo ? <Pic src={photo} className="h-full w-full" /> : <Icon name="person" />}</button>
      </header>
      <form role="search" className="relative flex max-w-2xl gap-3" onSubmit={(e) => { e.preventDefault(); onShop({ q: String(new FormData(e.currentTarget).get("q")).trim() }); }}>
        <Icon name="search" size={20} className="absolute left-4 top-3.5 text-muted" />
        <input name="q" maxLength={200} aria-label="Search all clothes" placeholder="Search clothes" className="min-h-12 w-full min-w-0 rounded-full bg-white pl-12 pr-4 shadow-soft placeholder:text-muted" /><button className="btn">Search</button>
      </form>

      {pieces.length === 0 ? <Empty title="The rail is empty" text="New clothes appear here as shops join." /> : <div className="mt-6 grid gap-8 lg:gap-10">
        <nav aria-label="Shop by type" className="grid gap-4">
          <ul className="no-bar -mx-5 flex gap-4 overflow-x-auto px-5 lg:mx-0 lg:gap-7 lg:px-0">{aisles.kinds.map((k) => <li key={k.kind} className="shrink-0"><button onClick={() => onShop({ kind: k.kind })} className="group grid w-[4.75rem] justify-items-center gap-2 text-[.8rem] font-medium lg:w-24 lg:text-sm"><Pic src={k.image} className="aspect-square w-full rounded-full border-[3px] border-white shadow-lift transition group-hover:border-brand" />{k.text}</button></li>)}</ul>
          <div className="no-bar -mx-5 flex gap-2.5 overflow-x-auto px-5 py-1 lg:mx-0 lg:px-0">{aisles.caps.map((c) => <button key={c} className="chip !min-h-11 !px-5" onClick={() => onShop({ cap: c })}>Under {rupees(c)}</button>)}</div>
        </nav>

        <div className="flex items-center gap-4 rounded-[2rem] bg-gradient-to-r from-brand to-[#8a1c1c] p-4 text-white lg:p-6">
          {photo ? <Pic src={photo} className="h-16 w-16 shrink-0 rounded-full border-2 border-white" /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15"><Icon name="scan" size={26} /></span>}
          <div className="min-w-0 flex-1"><p className="display text-lg font-semibold leading-tight">See it on you before you buy</p><p className="mt-0.5 text-sm text-white/85">{!signedIn ? "Add one photo, then press Try on." : !photo ? "Add your photo to begin." : left ? `${left} try-ons left. Press Try on anywhere.` : "You have used today’s try-ons."}</p></div>
          {photo && !left ? <Link href="/credits" className="btn btn-light shrink-0">Get more</Link> : !photo && <button className="btn btn-light shrink-0" onClick={onPhotos}>Add photo</button>}
        </div>

        {aisles.featured.length > 0 && <Row title="Featured"><Strip pieces={aisles.featured} {...act} /></Row>}
        {aisles.fresh.length > 0 && <Row title="New in" more={all({})}><Strip pieces={aisles.fresh} {...act} /></Row>}
        {liked.length > 0 && <Row title="Saved in my wardrobe" more={all({ only: true })}><Strip pieces={liked} {...act} /></Row>}
        {aisles.low.length > 3 && <Row title="Lowest prices" more={all({ cap: CAPS.find((c) => c >= aisles.low[Math.min(11, aisles.low.length - 1)].price!) })}><Strip pieces={aisles.low} {...act} /></Row>}
        {aisles.shops.length > 1 && <Row title="Shops"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{aisles.shops.map((s) => <li key={s.slug}><button onClick={() => onShop({ brand: s.slug })} className="card flex w-full items-center gap-4 p-3 text-left transition hover:shadow-lift"><Pic src={s.image} className="h-16 w-16 shrink-0 rounded-2xl" /><span className="min-w-0 flex-1"><span className="display block truncate font-semibold">{s.name}</span><span className="block text-sm text-muted">{s.n} {s.n === 1 ? "piece" : "pieces"}</span></span><Icon name="chevron" className="text-muted" /></button></li>)}</ul></Row>}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-10">
          <Row title="Not sure? Swipe" more={<TextButton onClick={() => setAt(at + 7)}>Shuffle</TextButton>}><Deck pieces={pieces} at={at} likes={likes} onKeep={onLike} onOpen={(p) => go("piece", p.id)} onTry={onTry} /></Row>
          <div className="grid min-w-0 content-start gap-8">
            <Row title="Ask the stylist">
              <form className="card p-4" onSubmit={(e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get("q")).trim(); if (q) onAsk(q); }}>
                <div className="flex gap-2"><input name="q" maxLength={200} aria-label="Tell the stylist what you need" placeholder="What is the occasion?" required className="min-h-12 w-full min-w-0 rounded-full bg-cream px-5 placeholder:text-muted" /><button className="round !h-12 !w-12 !bg-brand !text-white" aria-label="Ask"><Icon name="sparkle" size={20} /></button></div>
                <div className="mt-3 flex flex-wrap gap-2">{["Winter wedding", "Office, under ₹2,000", "Festive in red"].map((q) => <button type="button" key={q} onClick={() => onAsk(q)} className="min-h-11 rounded-full bg-blush/60 px-4 text-sm text-brand-dark hover:bg-blush">{q}</button>)}</div>
              </form>
            </Row>
            <button onClick={() => go("style")} className="card flex items-center gap-4 p-4 text-left transition hover:shadow-lift"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-blush/60 text-brand"><Icon name="swap" /></span><span className="flex-1"><span className="block font-semibold">Style a whole look</span><span className="block text-sm text-muted">Outfit, shoes and jewellery together, for one try-on.</span></span><Icon name="chevron" className="text-muted" /></button>
            {looks.length > 0 && <Row title="Your looks" more={<TextButton onClick={() => go("looks")}>See all</TextButton>}><ul className="no-bar -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 lg:mx-0 lg:px-0">{looks.slice(0, 8).map((l) => <li key={l.id} className="w-32 shrink-0"><button onClick={() => go("look", l.id)} aria-label={`Open ${l.title}`} className="card block w-full p-2 transition hover:shadow-lift"><Pic src={l.image_url} className="aspect-[3/4] w-full rounded-2xl" /></button></li>)}</ul></Row>}
          </div>
        </div>
      </div>}
    </>
  );
}

export function Closet({ pieces: all, total, likes, onLike, mine, looks, onEmpty, ask, setAsk, kind, setKind, brand, setBrand, cap, setCap, only, setOnly, brands, reply, searching, onSearch, onStylist, onClear, onTry, go }: { pieces: Piece[]; total: number; likes: Set<string>; onLike: (p: Piece) => void; mine: Piece[]; looks: SavedLook[]; onEmpty: () => void; ask: string; setAsk: (s: string) => void; kind: string; setKind: (k: string) => void; brand: string; setBrand: (b: string) => void; cap: number; setCap: (n: number) => void; only: boolean; setOnly: (v: boolean) => void; brands: { slug: string; name: string }[]; reply: string; searching: boolean; onSearch: () => void; onStylist: () => void; onClear: () => void; onTry: (p: Piece) => void; go: Go }) {
  const [sort, setSort] = useState("");
  const pieces = useMemo(() => {
    const list = (only ? mine.filter((p) => !kind || p.category === kind) : all).filter((p) => !cap || (p.price != null && p.price <= cap));
    return sort ? list.sort((a, b) => (a.price == null ? 1 : b.price == null ? -1 : sort === "low" ? a.price - b.price : b.price - a.price)) : list;
  }, [all, mine, kind, sort, cap, only]);
  // The newest look of each piece, so a piece already tried on shows the shopper wearing it.
  const worn = useMemo(() => { const m = new Map<string, SavedLook>(); for (const l of looks) if (!m.has(l.garment)) m.set(l.garment, l); return m; }, [looks]);
  const priced = pieces.filter((p) => p.price != null), sum = priced.reduce((n, p) => n + p.price!, 0);
  const narrowed = only || !!cap, shownTotal = narrowed ? pieces.length : total;
  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div><h1 className="text-3xl font-bold lg:text-4xl">{only ? "My wardrobe" : "Wardrobe"}</h1><p className="text-sm text-muted" role="status">{searching && !only ? "Looking…" : `${shownTotal} ${shownTotal === 1 ? "piece" : "pieces"}`}{only && priced.length > 0 && <>, {rupees(sum)} in total</>}{only && mine.length > 0 && <> · <button className="link" onClick={() => go("style")}>Style a look</button> · <button className="link" onClick={onEmpty}>Empty my wardrobe</button></>}</p></div>
        <div className="flex rounded-full bg-white p-1 shadow-soft" role="group" aria-label="Which clothes to show">{[[false, "All clothes"], [true, `My wardrobe${mine.length ? ` (${mine.length})` : ""}`]].map(([v, t]) => <button key={String(v)} aria-pressed={only === v} onClick={() => setOnly(v as boolean)} className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${only === v ? "bg-brand text-white" : "text-muted hover:text-ink"}`}>{t}</button>)}</div>
      </header>
      <div className="lg:flex lg:items-start lg:gap-6">
        {!only && <form role="search" className="relative flex gap-3 lg:w-[22rem] lg:shrink-0" onSubmit={(e) => { e.preventDefault(); onSearch(); }}>
          <Icon name="search" size={20} className="absolute left-4 top-3.5 text-muted" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={200} aria-label="Search the wardrobe" placeholder="Search clothes" className="min-h-12 w-full min-w-0 rounded-full bg-white pl-12 pr-4 shadow-soft placeholder:text-muted" />
          <button type="button" className="round !h-12 !w-12 !bg-brand !text-white" onClick={onStylist} aria-label="Ask the stylist"><Icon name="sparkle" size={20} /></button>
        </form>}
        <div className="no-bar -mx-5 mt-4 flex gap-3 overflow-x-auto px-5 py-2 lg:mx-0 lg:mt-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:py-0.5" role="group" aria-label="Filters">
          {[["", "All items"], ...Object.entries(KIND_PLURAL)].map(([v, t]) => <button key={v} className="chip" aria-pressed={kind === v} onClick={() => setKind(v)}>{t}</button>)}
          {!only && brands.length > 1 && <select aria-label="Brand" className="chip" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option>{brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>}
          <select aria-label="Price" className="chip" value={cap} onChange={(e) => setCap(Number(e.target.value))}><option value={0}>Any price</option>{CAPS.map((n) => <option key={n} value={n}>Under {rupees(n)}</option>)}</select>
          <select aria-label="Sort" className="chip" value={sort} onChange={(e) => setSort(e.target.value)}><option value="">Newest first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
        </div>
      </div>
      {reply && !only && <p className="rise mt-4 flex items-start gap-3 rounded-3xl border border-brand/10 bg-gradient-to-r from-blush/70 to-white p-4" role="status"><span className="round !h-10 !w-10 text-brand"><Icon name="sparkle" size={20} /></span><span className="self-center">{reply} <button onClick={onClear} className="link whitespace-nowrap">Show everything</button></span></p>}
      <ul className={`mt-5 grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 sm:gap-4 lg:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] lg:gap-5 ${searching && !only ? "opacity-50" : ""}`}>
        {pieces.map((p) => <li key={p.id} className="min-w-0"><ShopCard p={p} mine={only} look={only ? worn.get(p.id) : undefined} likes={likes} onLike={onLike} onTry={onTry} go={go} /></li>)}
      </ul>
      {!pieces.length && !searching && (narrowed ? <Empty title={only && !mine.length ? "Your wardrobe is empty" : "Nothing matches"} text={only && !mine.length ? "Press the heart on a piece, or try one on, and it is kept here." : "Try a higher price, or show everything."} action={<button className="cta w-full" onClick={() => { if (only && !mine.length) setOnly(false); else { setCap(0); setKind(""); } }}>{only && !mine.length ? "Browse all clothes" : "Show everything"}</button>} /> : <Empty title={reply ? "Nothing on the rail" : "The rail is empty"} text={reply ? "Try other words, or show everything." : "New clothes appear here as brands join."} />)}
      {!narrowed && total > pieces.length && pieces.length > 0 && <p className="mt-6 text-center text-sm text-muted">Showing {pieces.length} of {total}. Search to find the rest.</p>}
    </>
  );
}

export const Empty = ({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) => (
  <div className="mx-auto grid max-w-xs justify-items-center py-10 text-center"><span className="mb-7 grid h-44 w-44 place-items-center rounded-full border-4 border-white bg-blush text-brand shadow-lift"><Icon name="hanger" size={72} /></span><h2 className="text-xl">{title}</h2><p className="mt-2 text-muted">{text}</p>{action && <div className="mt-6 w-full">{action}</div>}</div>
);

export function PieceView({ p, likes, onLike, more, same, busy, adding, sized, mirror, go, onBack, onTry, onSize }: { p: Piece; likes: Set<string>; onLike: (p: Piece) => void; /** Same kind of thing. */ more: Piece[]; /** From the same shop. */ same: Piece[]; busy: boolean; adding: boolean; sized: boolean; mirror: boolean; go: Go; onBack: () => void; onTry: (p: Piece) => void; onSize: () => void }) {
  const [sent, setSent] = useState(false), liked = likes.has(p.id), act = { likes, onLike, onTry, go };
  const send = async () => { const url = `${location.origin}/tryon?piece=${p.id}`; if (navigator.share) await navigator.share({ title: p.title, text: `Try this on yourself: ${p.title} from ${p.brand}`, url }).catch(() => {}); else if (await copy(url)) { setSent(true); setTimeout(() => setSent(false), 2200); } };
  return (
    <>
      <Bar title="Wardrobe" onBack={onBack}><button className="round" onClick={() => onLike(p)} aria-pressed={liked} aria-label={liked ? "Remove from my wardrobe" : "Add to my wardrobe"}><Icon key={String(liked)} name={liked ? "heart" : "heart-outline"} size={20} className={liked ? "pop text-brand" : ""} /></button></Bar>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-12">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-blush shadow-lift">
          <Pic src={p.image} alt={p.title} className="aspect-[3/4] w-full" />
          <div className="absolute left-4 top-4 flex flex-wrap gap-2 pr-4">{[KIND[p.category], ...p.tags.filter((t) => !/^new\b/i.test(t)).slice(0, 2)].filter(Boolean).map((t) => <Tag key={t}><span className="capitalize">{t}</span></Tag>)}</div>
        </div>
        <div className="content-center lg:grid lg:max-w-lg">
          <h1 className="text-2xl font-bold lg:text-4xl">{p.title}</h1><p className="mt-1 text-sm text-muted">From <Link href={`/shop/${p.brandSlug}`} className="link">{p.brand}</Link></p>
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="card !rounded-[2rem] p-4"><span className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-blush/60 text-brand"><Icon name="hanger" /></span><p className="text-[.8rem] text-muted">Price</p><p className="text-lg font-semibold">{p.price != null ? rupees(p.price) : "See store"}</p></div>
            <button onClick={onSize} className="card !rounded-[2rem] p-4 text-left transition hover:shadow-lift"><span className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-blush/60 text-brand"><Icon name="person" /></span><span className="block text-[.8rem] text-muted">Your size</span><span className="block text-lg font-semibold">{p.size?.size ?? (sized ? "No close size" : "Find it")}</span></button>
          </div>
          <div className="mt-5 flex items-center gap-4 rounded-[2rem] border border-brand/10 bg-gradient-to-r from-blush/60 to-white p-4"><span className="round !h-10 !w-10 text-brand"><Icon name="sparkle" size={20} /></span><div><p className="text-sm font-medium">{p.size ? "Size suggestion" : "See it on you"}</p><p className="text-[.85rem] text-muted">{p.size?.note ?? "Your own photo, wearing this. It takes about 15 seconds."}</p></div></div>
          {/* On a phone the price and both buttons stay in reach while the page scrolls. */}
          <div className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 rounded-[1.75rem] bg-white p-2 shadow-[0_8px_30px_-6px_rgb(60_10_10/.35)] lg:static lg:mt-6 lg:gap-3 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
            {p.price != null && <span className="shrink-0 pl-3 pr-1 text-lg font-bold lg:hidden">{rupees(p.price)}</span>}
            <button className={`cta !min-h-12 flex-1 !px-3 lg:!min-h-14 ${p.buy ? "!bg-blush/70 !text-brand-dark" : "cta-main"}`} disabled={busy} onClick={() => onTry(p)}><Icon name="style" size={20} />{busy ? "Finishing…" : adding ? "Add to look" : "Try on"}</button>
            {p.buy && <a href={`/go/${p.id}`} target="_blank" rel="noopener" className="cta cta-main !min-h-12 flex-1 !px-3 lg:!min-h-14">Buy</a>}
          </div>
          <div className="mt-5 grid grid-flow-col auto-cols-fr gap-3 lg:mt-3">
            {mirror && <button className="cta" onClick={() => go("mirror", p.id)}>See in mirror</button>}
            <button className="cta" onClick={send}>{sent ? "Link copied ✓" : "Send to a friend"}</button>
          </div>
        </div>
      </div>
      {more.length > 0 && <div className="mt-10"><Row title="More like this"><Strip pieces={more} {...act} /></Row></div>}
      {same.length > 0 && <div className="mt-8"><Row title={`More from ${p.brand}`} more={<Link href={`/shop/${p.brandSlug}`} className="text-sm font-medium text-brand hover:underline">Visit shop</Link>}><Strip pieces={same} {...act} /></Row></div>}
    </>
  );
}

export function Looks({ looks, go, onHeart, onAdd }: { looks: SavedLook[]; go: Go; onHeart: (l: SavedLook) => void; onAdd: (l: SavedLook) => void }) {
  const [tab, setTab] = useState<"all" | "saved" | "compare">("all"), [pair, setPair] = useState<string[]>([]);
  const list = looks.filter((l) => tab !== "saved" || l.saved), two = pair.map((id) => looks.find((l) => l.id === id)).filter((l) => !!l), comparing = tab === "compare";
  return (
    <>
      <Title over="Your collection" action={<button className="round !h-12 !w-12 text-brand" onClick={() => go("closet")} aria-label="Try on something new"><Icon name="plus" /></button>}>Your looks</Title>
      {!looks.length ? <Empty title="Start your collection" text="Everything you try on is kept here, private to you." action={<button className="cta cta-main w-full" onClick={() => go("closet")}><Icon name="hanger" />Choose something</button>} /> : <>
        <div className="no-bar -mx-5 flex gap-3 overflow-x-auto px-5 py-2 lg:mx-0 lg:px-0">{([["all", "All"], ["saved", "Favourites"], ["compare", "Compare two"]] as const).map(([v, t]) => <button key={v} className="chip" aria-pressed={tab === v} onClick={() => { setTab(v); setPair([]); }}>{t}</button>)}</div>
        {comparing && <p role="status" className="mt-3 text-muted">{two.length < 2 ? `Choose ${2 - two.length} look${two.length ? "" : "s"}.` : "Side by side. Choose another look to swap it in."}</p>}
        {two.length === 2 && <div className="mt-4 grid max-w-3xl grid-cols-2 gap-4">{two.map((l) => <figure key={l.id} className="card !rounded-[2rem] p-3"><Pic src={l.image_url} alt={`You wearing ${l.title}`} className="aspect-[3/4] w-full rounded-3xl" /><figcaption className="mt-2 px-1 text-sm">{l.title}</figcaption></figure>)}</div>}
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] lg:gap-5">
          {list.map((l) => <li key={l.id} className={`card relative min-w-0 !rounded-[2rem] p-2 ring-3 ${pair.includes(l.id) ? "ring-brand" : "ring-transparent"}`}>
            <button aria-pressed={comparing ? pair.includes(l.id) : undefined} className="block w-full text-left" onClick={() => (comparing ? setPair(pair.includes(l.id) ? pair.filter((x) => x !== l.id) : [...pair.slice(-1), l.id]) : go("look", l.id))}>
              <Pic src={l.image_url} className="aspect-[3/4] w-full rounded-3xl" /><span className="display mt-3 block truncate px-2 font-semibold">{l.title}</span><span className="block truncate px-2 text-[.8rem] text-muted">{l.items.length > 1 ? `${l.items.length} pieces` : l.brand}{l.edited && " • Edited"}</span></button>
            {!comparing && <><button onClick={() => onHeart(l)} aria-pressed={l.saved} aria-label={`Favourite ${l.title}`} className="glass absolute right-4 top-4 grid h-11 w-11 place-items-center"><Icon name={l.saved ? "heart" : "heart-outline"} size={20} className={l.saved ? "text-white" : "text-white/60"} /></button>
              <button onClick={() => onAdd(l)} className="mx-1 my-2 flex min-h-11 w-[calc(100%-.5rem)] items-center justify-center gap-2 rounded-2xl bg-cream text-[.8rem] font-semibold text-brand hover:bg-blush"><Icon name="hanger" size={18} />Add a piece</button></>}
          </li>)}
        </ul>
        {!list.length && <p className="mt-6 text-muted">No favourites yet. Press the heart on a look you love.</p>}
      </>}
    </>
  );
}

export function LookView({ look, before, fresh, waiting, cancel, go, onBack, onHeart, onAdd, onGone, onLink }: { look: SavedLook | null; before: string | null; fresh: boolean; waiting: Piece | null; cancel: React.ReactNode; go: Go; onBack: () => void; onHeart: (l: SavedLook) => void; onAdd: (l: SavedLook) => void; onGone: (l: SavedLook) => void; onLink: (l: SavedLook, url: string | null) => void }) {
  const [error, setError] = useState(""), [sharing, setSharing] = useState(false);
  const run = (f: () => Promise<void>) => () => { setError(""); f().catch((e) => setError(message(e))); };
  if (!look) return waiting && (
    <>
      <Bar title="Your new look" onBack={onBack} />
      <div className="sheen relative mx-auto max-w-md overflow-hidden rounded-[2rem] bg-blush shadow-lift"><Pic src={before ?? waiting.image} className="aspect-[3/4] w-full" /><div className="absolute inset-x-0 top-5 z-10 flex justify-center"><p role="status" className="glass flex items-center gap-2 px-4 py-2 text-sm font-medium"><Icon name="sparkle" size={18} />Dressing you…</p></div><div className="absolute inset-x-0 bottom-5 z-10 flex justify-center">{cancel}</div></div>
      <div className="mx-auto mt-6 flex max-w-md items-center gap-4"><Pic src={waiting.image} className="h-16 w-16 rounded-full border-2 border-brand" /><div className="min-w-0"><p className="display truncate font-semibold">{waiting.title}</p><p className="text-sm text-muted">About 20 seconds. You can keep browsing.</p></div></div>
    </>
  );
  return (
    <>
      <Bar title="Your look" onBack={onBack}><a className="round" href={look.image_url} target="_blank" rel="noopener" aria-label="See full size"><Icon name="expand" size={20} /></a></Bar>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-12">
        <div className="self-start"><Compare before={before} after={look.image_url} alt={`AI preview of you wearing ${look.title}`} reveal={fresh}><div className="pointer-events-none absolute bottom-4 left-4 flex gap-2"><Tag>AI preview</Tag>{look.items.length > 1 && <Tag>{look.items.length} pieces</Tag>}</div></Compare>{before && <p className="mt-3 text-center text-sm text-muted">Drag across the picture to compare with your photo.</p>}</div>
        <div className="min-w-0 content-center lg:grid lg:max-w-lg lg:grid-cols-1">
          <h1 className="text-2xl font-bold lg:text-3xl">{look.title}</h1><p className="mt-1 text-sm text-muted">From {look.brand}</p>
          {look.items.length > 0 && <div className="mt-6"><Row title="Shop this look" more={look.items.filter((i) => i.price != null).length > 1 && <span className="text-sm font-medium">{rupees(look.items.reduce((n, i) => n + (i.price ?? 0), 0))} in total</span>}>
            <ul className="grid grid-cols-1 gap-3">{look.items.map((i) => <li key={i.id} className="card flex items-center gap-3 p-2.5"><button onClick={() => go("piece", i.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Pic src={i.image} className="h-16 w-14 shrink-0 rounded-2xl" /><span className="min-w-0"><span className="block truncate text-sm font-medium">{i.title}</span><span className="block font-bold">{i.price != null ? rupees(i.price) : <span className="text-sm font-normal text-muted">{KIND[i.category] ?? "Piece"}</span>}</span></span></button>{i.buy && <a href={`/go/${i.id}`} target="_blank" rel="noopener" aria-label={`Buy ${i.title}`} className="btn shrink-0">Buy</a>}</li>)}</ul></Row></div>}
          <button onClick={() => go("studio", look.id)} className="mt-6 flex w-full items-center gap-4 rounded-[2rem] border border-brand/10 bg-gradient-to-r from-blush/70 to-white p-4 text-left transition hover:shadow-lift"><span className="round !h-11 !w-11 text-brand"><Icon name="edit" size={20} /></span><span className="flex-1"><span className="block font-semibold">{look.edited ? "Open your edit" : "Edit with AI"}</span><span className="block text-[.85rem] text-muted">Change the background, pose, hair or colour, in layers.</span></span><Icon name="chevron" className="text-muted" /></button>
          <div className="mt-6 grid grid-cols-2 gap-4"><button className="cta" onClick={() => onAdd(look)}><Icon name="hanger" className="text-brand" />Add a piece</button><button className="cta cta-main" aria-pressed={look.saved} onClick={() => onHeart(look)}><Icon name={look.saved ? "check" : "heart"} />{look.saved ? "Saved" : "Save look"}</button></div>
          <div className="mt-3 grid grid-flow-col auto-cols-fr gap-4"><button className="cta" onClick={() => setSharing(true)}><Icon name="sparkle" className="text-brand" />{look.share ? "Shared" : "Share"}</button></div>
          <ShareSheet look={look} open={sharing} onClose={() => setSharing(false)} onLink={(url) => onLink(look, url)} />
          <Alert>{error}</Alert>
          <p className="mt-5 text-sm text-muted">Real fit and colour can differ. <button className="link" onClick={run(async () => { if (!confirm("Delete this look for good?")) return; await api(`/api/looks/${look.id}`, { method: "DELETE" }); onGone(look); })}>Delete look</button></p>
        </div>
      </div>
    </>
  );
}

export function Profile({ name, photo, photos, sized, onPhotos, onSize, onSignUp }: { name: string | null; photo: string | null; photos: number; sized: boolean; onPhotos: () => void; onSize: () => void; onSignUp: () => void }) {
  const [error, setError] = useState("");
  if (!name) return <><Title>Profile</Title><Empty title="Make it yours" text="Create an account to keep your photo, your size and every look." action={<button className="cta cta-main w-full" onClick={onSignUp}>Sign up or log in</button>} /></>;
  const line = "card flex min-h-[4.5rem] w-full items-center gap-4 px-4 text-left font-medium transition hover:shadow-lift";
  const inside = (icon: string, text: string, note?: string) => <><span className="grid h-10 w-10 place-items-center rounded-full bg-blush/60 text-brand"><Icon name={icon} /></span><span className="flex-1">{text}</span>{note && <span className="text-sm font-normal text-muted">{note}</span>}<Icon name="chevron" className="text-muted" /></>;
  const over = "mb-3 mt-7 px-2 text-xs font-bold uppercase tracking-wider text-muted";
  return (
    <div className="max-w-2xl">
      <Title>Profile</Title>
      <div className="flex items-center gap-4"><button onClick={onPhotos} aria-label="Change your photo" className="relative"><span className="display grid h-16 w-16 place-items-center overflow-hidden rounded-full border-2 border-white bg-blush text-2xl font-bold text-brand shadow-lift">{photo ? <Pic src={photo} className="h-full w-full" /> : name[0]?.toUpperCase()}</span><span className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-brand text-white"><Icon name="edit" size={11} /></span></button><p className="display text-lg font-semibold">{name}</p></div>
      <h2 className={`${over} !font-sans`}>For you</h2><div className="grid gap-3"><button className={line} onClick={onPhotos}>{inside("scan", "Your photos", photos ? String(photos) : "Add one")}</button><button className={line} onClick={onSize}>{inside("hanger", "Your measurements", sized ? undefined : "Add")}</button></div>
      <h2 className={`${over} !font-sans`}>General</h2><div className="grid gap-3"><Link className={line} href="/credits">{inside("sparkle", "Get more try-ons")}</Link><Link className={line} href="/account">{inside("person", "Account")}</Link><Link className={line} href="/privacy">{inside("lock", "Data and privacy")}</Link></div>
      <Alert>{error}</Alert>
      <button className="mx-auto mt-6 block min-h-11 px-6 text-sm font-medium text-[#b3261e] hover:underline" onClick={async () => { try { await api("/api/auth/logout", { method: "POST" }); location.replace("/"); } catch (e) { setError(message(e)); } }}>Log out</button>
    </div>
  );
}

export function SizeForm({ value, onSaved }: { value: Measurements | null; onSaved: (m: Measurements) => void }) {
  const [error, setError] = useState(""), [cm, setCm] = useState(false);
  const show = (n?: number) => (n ? String(cm ? Math.round(n * 2.54) : n) : "");
  return (
    <form className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget), m: Measurements = {};
      for (const k of ["bust", "waist", "hip"] as const) { const n = Number(f.get(k)); if (n) m[k] = cm ? Math.round((n / 2.54) * 10) / 10 : n; }
      try { await api("/api/me", { method: "PATCH", json: m }); onSaved(m); } catch (x) { setError(message(x)); }
    }}>
      <h2 className="text-2xl">Find your size</h2>
      <p className="text-muted">Measure around your body, not your clothes. Fill in what you know. Each brand’s own size chart is used.</p>
      <div className="flex gap-2" role="group" aria-label="Units">{[false, true].map((c) => <button type="button" key={String(c)} className="chip" aria-pressed={cm === c} onClick={() => setCm(c)}>{c ? "cm" : "inches"}</button>)}</div>
      <div className="grid grid-cols-3 gap-3" key={String(cm)}>{(["bust", "waist", "hip"] as const).map((k) => <label key={k} className="field capitalize">{k}<input name={k} type="number" inputMode="decimal" step="any" min={0} className="input" defaultValue={show(value?.[k])} /></label>)}</div>
      <Alert>{error}</Alert><button className="cta cta-main">Show my sizes</button>
      <p className="text-sm text-muted">The try-on image shows style, not fit. Use this suggestion for fit.</p>
    </form>
  );
}
