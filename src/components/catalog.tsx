"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Facets, Piece, Shop } from "@/lib/closet";
import { KIND_PLURAL } from "@/lib/kinds";
import { BrandCard, NewBadge } from "./brand";
import { api, message, rupees } from "./client";
import { copy } from "./Share";
import { Bar, CAPS, Empty, Pic, ShopCard, type CardActions, type Go } from "./shop";
import { Alert, Dialog, Icon } from "./ui";

type Found = { pieces: Piece[]; total: number; page: number; pages: number; facets: Facets };
type Patch = Partial<Record<"q" | "kind" | "brand" | "cap" | "tag" | "sort" | "page", string>>;
/** Pages already seen, so going back is instant and lands on the same spot. */
const seen = new Map<string, Found>();
const SORTS = [["", "Recommended"], ["new", "Newest first"], ["low", "Price: low to high"], ["high", "Price: high to low"]];

/** Opens the full list, narrowed to what was pressed. The address holds the choices, so it can be shared. */
export function openList(f: Patch) {
  window.history.pushState(null, "", `/tryon?${new URLSearchParams({ view: "closet", ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })}`);
  window.scrollTo(0, 0);
}
/** Changes some of the choices in the address. Filters replace the current step, so Back leaves the list instead of undoing them one by one. */
function change(patch: Patch, step = false) {
  const p = new URLSearchParams(window.location.search);
  p.delete("page");
  for (const [k, v] of Object.entries(patch)) if (v) p.set(k, v); else p.delete(k);
  window.history[step ? "pushState" : "replaceState"](null, "", `/tryon?${p}`);
  if (step) window.scrollTo(0, 0);
}

/** Search and the shop's sections, on top of every shop page. */
export function ShopNav({ at, kinds, go }: { at: string; kinds: string[]; go: Go }) {
  const p = useSearchParams(), q = at === "closet" ? p.get("q") ?? "" : "", kind = at === "closet" && !q ? p.get("kind") ?? "" : "", fresh = at === "closet" && !q && !kind && p.get("sort") === "new";
  const tabs: [string, boolean, () => void][] = [
    ["For you", at === "home", () => go("home")], ["New in", fresh, () => openList({ sort: "new" })],
    ...Object.keys(KIND_PLURAL).filter((k) => kinds.includes(k)).map((k): [string, boolean, () => void] => [KIND_PLURAL[k], kind === k, () => openList({ kind: k })]),
    ["Brands", at === "brands" || at === "brand", () => go("brands")],
  ];
  return (
    <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-2 lg:gap-3">
      <form key={q} role="search" className="relative flex gap-3 lg:max-w-2xl" onSubmit={(e) => { e.preventDefault(); openList({ q: String(new FormData(e.currentTarget).get("q")).trim() }); }}>
        <Icon name="search" size={20} className="absolute left-4 top-3.5 text-muted max-sm:!hidden" />
        <input name="q" type="search" defaultValue={q} maxLength={200} aria-label="Search clothes and brands" placeholder="Search clothes and brands" className="min-h-12 w-full min-w-0 rounded-full bg-white pl-5 pr-4 shadow-soft placeholder:text-muted sm:pl-12" /><button className="btn max-sm:h-12 max-sm:w-12 max-sm:shrink-0 max-sm:!px-0" aria-label="Search"><Icon name="search" size={20} className="sm:!hidden" /><span className="max-sm:hidden">Search</span></button>
      </form>
      <nav aria-label="Shop sections" className="no-bar -mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0"><ul className="flex min-w-max gap-6 border-b border-line lg:gap-8">{tabs.map(([text, on, open]) => <li key={text}><button onClick={open} aria-current={on ? "page" : undefined} className={`-mb-px min-h-12 border-b-[3px] font-medium ${on ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}>{text}</button></li>)}</ul></nav>
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <fieldset className="border-t border-line py-4 first:border-0 first:pt-0"><legend className="float-left mb-2 w-full font-semibold">{title}</legend><div className="clear-both grid">{children}</div></fieldset>;
const Pick = ({ type, name, on, n, onPick, children }: { type: "radio" | "checkbox"; name: string; on: boolean; n?: number; onPick: () => void; children: React.ReactNode }) => (
  <label className="flex min-h-11 items-center gap-3 text-[.95rem] lg:min-h-9"><input type={type} name={name} checked={on} onChange={onPick} className="h-[1.15rem] w-[1.15rem] shrink-0 accent-brand" /><span className="min-w-0 flex-1 truncate first-letter:uppercase">{children}</span>{n !== undefined && <span className="text-sm tabular-nums text-muted">{n}</span>}</label>
);
function Filters({ id, facets, shops, inShop, kind, brands, cap, tag }: { /** Keeps the two copies on the page apart. */ id: string; facets: Facets; shops: Shop[]; inShop: boolean; kind: string; brands: string[]; cap: string; tag: string }) {
  const [word, setWord] = useState(""), kinds = Object.keys(KIND_PLURAL).filter((k) => facets.kinds[k] || k === kind), tags = Object.entries(facets.tags).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const sellers = shops.filter((s) => brands.includes(s.slug) || (facets.brands[s.slug] && s.name.toLowerCase().includes(word.toLowerCase())));
  const toggle = (slug: string) => change({ brand: (brands.includes(slug) ? brands.filter((b) => b !== slug) : [...brands, slug]).join(",") });
  if (tag && !tags.some(([t]) => t === tag)) tags.push([tag, facets.tags[tag] ?? 0]);
  return (
    <div>
      {!inShop && (shops.length > 1 || brands.length > 0) && <Group title="Brand">
        {shops.length > 8 && <input value={word} onChange={(e) => setWord(e.target.value)} aria-label="Find a brand" placeholder="Find a brand" className="input mb-2 !rounded-full" />}
        <div className="max-h-72 overflow-y-auto pr-3">{sellers.map((s) => <Pick key={s.slug} type="checkbox" name={`${id}-brand`} on={brands.includes(s.slug)} n={facets.brands[s.slug] ?? 0} onPick={() => toggle(s.slug)}>{s.name}</Pick>)}{!sellers.length && <p className="py-2 text-sm text-muted">No brand matches.</p>}</div>
      </Group>}
      {(kinds.length > 1 || kind) && <Group title="Type"><Pick type="radio" name={`${id}-kind`} on={!kind} onPick={() => change({ kind: "" })}>Everything</Pick>{kinds.map((k) => <Pick key={k} type="radio" name={`${id}-kind`} on={kind === k} n={facets.kinds[k] ?? 0} onPick={() => change({ kind: k })}>{KIND_PLURAL[k]}</Pick>)}</Group>}
      <Group title="Price"><Pick type="radio" name={`${id}-cap`} on={!cap} onPick={() => change({ cap: "" })}>Any price</Pick>{CAPS.map((c) => <Pick key={c} type="radio" name={`${id}-cap`} on={cap === String(c)} onPick={() => change({ cap: String(c) })}>Under {rupees(c)}</Pick>)}</Group>
      {tags.length > 0 && <Group title="Style">{[["", 0] as [string, number], ...tags].map(([t, n]) => <Pick key={t} type="radio" name={`${id}-tag`} on={tag === t} n={t ? n : undefined} onPick={() => change({ tag: t })}>{t || "Any style"}</Pick>)}</Group>}
    </div>
  );
}

function Pages({ page, pages }: { page: number; pages: number }) {
  if (pages < 2) return null;
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) < 2), to = (n: number) => change({ page: n > 1 ? String(n) : "" }, true);
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      <button className="chip !px-4" disabled={page === 1} style={page === 1 ? { visibility: "hidden" } : undefined} onClick={() => to(page - 1)}>Previous</button>
      {near.map((n, i) => <span key={n} className="flex items-center gap-2">{i > 0 && n - near[i - 1] > 1 && <span aria-hidden>…</span>}<button aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} className={`grid h-11 w-11 place-items-center rounded-full font-medium ${n === page ? "bg-brand text-white" : "bg-white shadow-soft hover:text-brand"}`} onClick={() => to(n)}>{n}</button></span>)}
      <button className="chip !px-4" style={page === pages ? { visibility: "hidden" } : undefined} disabled={page === pages} onClick={() => to(page + 1)}>Next</button>
    </nav>
  );
}

/** Clothes to look through: filters, order and pages. Inside a brand's shop it shows that brand only. */
export function Listing({ shop, shops, onSeen, onStylist, go, ...act }: CardActions & { shop?: Shop; shops: Shop[]; onSeen: (p: Piece[]) => void; onStylist: (q: string) => void }) {
  const params = useSearchParams(), is = (k: string) => params.get(k) ?? "", q = shop ? "" : is("q"), kind = is("kind"), cap = is("cap"), tag = is("tag"), sort = is("sort"), brands = shop ? [shop.slug] : is("brand").split(",").filter(Boolean);
  const key = new URLSearchParams({ q, category: kind, brand: brands.join(","), cap, tag, sort, page: is("page") || "1" }).toString();
  const [last, setLast] = useState<Found | null>(null), [fail, setFail] = useState<{ key: string; text: string } | null>(null), [again, setAgain] = useState(0), [open, setOpen] = useState(false), tell = useRef(onSeen);
  useEffect(() => { tell.current = onSeen; });
  useEffect(() => {
    let on = true;
    const show = (f: Found) => { tell.current(f.pieces); setLast(f); }, had = seen.get(key);
    void (had ? Promise.resolve(had) : api<Found>(`/api/closet?${key}`)).then((f) => { seen.set(key, f); if (on) show(f); }).catch((e) => { if (on) setFail({ key, text: message(e) }); });
    return () => { on = false; };
  }, [key, again]);
  const now = seen.get(key), found = now ?? last, failed = !now && fail?.key === key, wait = !now && !failed;
  const named = q ? shops.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3) : [];
  const chips: [string, Patch][] = [...(shop ? [] : brands.map((b): [string, Patch] => [shops.find((s) => s.slug === b)?.name ?? b, { brand: brands.filter((x) => x !== b).join(",") }])), ...(kind && (shop || q) ? [[KIND_PLURAL[kind] ?? kind, { kind: "" }] as [string, Patch]] : []), ...(cap ? [[`Under ${rupees(Number(cap) || 0)}`, { cap: "" }] as [string, Patch]] : []), ...(tag ? [[tag, { tag: "" }] as [string, Patch]] : [])];
  const none: Patch = { ...(shop ? {} : { brand: "" }), kind: shop || q ? "" : kind, cap: "", tag: "" }, count = found?.total ?? 0;
  const filters = (id: string) => found && <Filters id={id} facets={found.facets} shops={shops} inShop={!!shop} kind={kind} brands={brands} cap={cap} tag={tag} />;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">{shop ? <h2 className="text-2xl">All pieces</h2> : <h1 className="text-3xl font-bold lg:text-4xl">{q ? `“${q}”` : KIND_PLURAL[kind] ?? (sort === "new" ? "New in" : "All clothes")}</h1>}<p className="text-sm text-muted" role="status">{wait ? "Looking…" : failed ? "" : `${count} ${count === 1 ? "piece" : "pieces"}`}</p></div>
        <div className="flex gap-3"><button className="chip lg:hidden" onClick={() => setOpen(true)} disabled={!found}>Filter{chips.length ? ` (${chips.length})` : ""}</button>
          <select aria-label="Sort" className="chip" value={sort} onChange={(e) => change({ sort: e.target.value })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
      </div>
      {chips.length > 0 && <div className="mb-4 flex flex-wrap items-center gap-2">{chips.map(([t, p]) => <button key={t} onClick={() => change(p)} aria-label={`Remove filter ${t}`} className="min-h-11 rounded-full bg-blush px-4 text-sm font-medium text-brand-dark"><span className="inline-block first-letter:uppercase">{t}</span> ✕</button>)}<button className="link min-h-11 px-2 text-sm" onClick={() => change(none)}>Clear all</button></div>}
      {q && <div className="mb-6 grid gap-4"><p className="text-sm">Want help choosing? <button className="link" onClick={() => onStylist(q)}>Ask the stylist about “{q}”</button></p>{named.length > 0 && <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{named.map((s) => <li key={s.slug}><button className="block h-full w-full" onClick={() => go("brand", s.slug)}><BrandCard s={s} /></button></li>)}</ul>}</div>}
      {failed && <div className="mb-4"><Alert>{fail!.text} <button className="underline underline-offset-3" onClick={() => { setFail(null); setAgain(again + 1); }}>Try again</button></Alert></div>}
      <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-7">
        <aside aria-label="Filters" className="card hidden self-start p-5 lg:block">{filters("side") ?? <div className="h-96" />}</aside>
        <div className="min-w-0">
          {!found && wait ? <ul aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <li key={i} className="card relative aspect-[3/5] overflow-hidden !rounded-[1.75rem] sheen" />)}</ul>
            : <ul className={`grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 ${wait ? "opacity-50" : ""}`}>{found?.pieces.map((p) => <li key={p.id} className="min-w-0"><ShopCard p={p} {...act} go={go} /></li>)}</ul>}
          {now && !count && <Empty title="Nothing matches" text={chips.length ? "Take off a filter to see more." : "Try other words, or look through every piece."} action={<button className="cta w-full" onClick={() => (chips.length ? change(none) : openList({}))}>{chips.length ? "Clear filters" : "See all clothes"}</button>} />}
          {found && !failed && <Pages page={found.page} pages={found.pages} />}
        </div>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} label="Filter"><h2 className="mb-4 text-2xl">Filter</h2>{filters("sheet")}<div className="sticky -bottom-6 -mx-6 -mb-6 bg-white p-4"><button className="btn w-full" onClick={() => setOpen(false)}>{wait ? "Looking…" : `Show ${count} ${count === 1 ? "piece" : "pieces"}`}</button></div></Dialog>
    </>
  );
}

/** One brand's own page inside the shop. */
export function BrandPage({ s, onBack, ...rest }: Omit<React.ComponentProps<typeof Listing>, "shop"> & { s: Shop; onBack: () => void }) {
  const [sent, setSent] = useState(false);
  const send = async () => { const url = `${location.origin}/shop/${s.slug}`; if (navigator.share) await navigator.share({ title: s.name, text: `Try on clothes from ${s.name}`, url }).catch(() => {}); else if (await copy(url)) { setSent(true); setTimeout(() => setSent(false), 2200); } };
  return (
    <>
      <Bar title="Brand" onBack={onBack} />
      <header className="mb-8 overflow-hidden rounded-[2rem] bg-white shadow-soft">
        <div className="grid h-52 grid-cols-3 grid-rows-[minmax(0,1fr)] gap-1 lg:h-72">{s.images.map((src) => <Pic key={src} src={src} className={`h-full w-full ${s.images.length === 1 ? "col-span-3" : ""}`} />)}</div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 lg:p-7">
          <div className="min-w-0 max-w-2xl">{s.isNew && <NewBadge />}<h1 className="mt-1 text-3xl font-bold [overflow-wrap:anywhere] lg:text-4xl">{s.name}</h1>{s.about && <p className="mt-1">{s.about}</p>}<p className="mt-1 text-sm text-muted">{s.count} {s.count === 1 ? "piece" : "pieces"}{s.from != null && `, from ${rupees(s.from)}`}</p></div>
          <button className="btn btn-quiet" onClick={send}>{sent ? "Link copied ✓" : "Share this shop"}</button>
        </div>
      </header>
      <Listing key={s.slug} shop={s} {...rest} />
    </>
  );
}

/** Every brand in the shop, new ones first. */
export function Brands({ shops, go }: { shops: Shop[]; go: Go }) {
  const [word, setWord] = useState(""), fresh = shops.filter((s) => s.isNew), all = shops.filter((s) => s.name.toLowerCase().includes(word.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const grid = (list: Shop[]) => <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((s) => <li key={s.slug}><button className="block h-full w-full" onClick={() => go("brand", s.slug)}><BrandCard s={s} /></button></li>)}</ul>;
  return (
    <div className="grid gap-9">
      <header><h1 className="text-3xl font-bold lg:text-4xl">Brands</h1><p className="text-sm text-muted">{shops.length} {shops.length === 1 ? "brand" : "brands"} to try on</p></header>
      {fresh.length > 0 && !word && <section><h2 className="mb-3 text-2xl">Just joined</h2>{grid(fresh)}</section>}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">All brands, A to Z</h2>{shops.length > 6 && <input type="search" value={word} onChange={(e) => setWord(e.target.value)} aria-label="Find a brand" placeholder="Find a brand" className="min-h-12 rounded-full bg-white px-5 shadow-soft placeholder:text-muted max-sm:w-full" />}</div>
        {all.length ? grid(all) : <p className="text-muted">No brand has that name.</p>}
      </section>
      <SellHere />
    </div>
  );
}
export const SellHere = () => <aside className="flex flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-blush p-6 lg:p-8"><div><p className="display text-xl font-semibold">Sell clothes?</p><p>New brands start at the top of the Shop.</p></div><div className="flex flex-wrap gap-3"><Link href="/dashboard" prefetch={false} className="btn btn-quiet">Brand login</Link><Link href="/brands" className="btn">Open your shop</Link></div></aside>;
