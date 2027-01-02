import "server-only";
import type { Brand, Measurements } from "@/db/schema";
import { canSell } from "./plans";
import { suggestSize, type SizeAdvice } from "./size";
import { garmentUrl } from "./storage";
import { publicClothes } from "./tryon";

export type Piece = { id: string; title: string; brand: string; brandSlug: string; category: string; tags: string[]; price: number | null; image: string; buy: boolean; featured: boolean; newBrand: boolean; size: SizeAdvice | null; /** How the shopper wants it worn, chosen at the mirror. */ way?: string };
type Row = Awaited<ReturnType<typeof publicClothes>>[number];

export const piece = ({ g, b }: Row, m?: Measurements | null): Piece => ({
  id: g.publicId, title: g.title, brand: b.name, brandSlug: b.slug, category: g.category, tags: g.tags ? g.tags.split(",") : [], price: g.price == null ? null : g.price / 100,
  image: garmentUrl(g.image), buy: canBuy(g, b), featured: isFeatured(g), newBrand: isNewBrand(b), size: suggestSize(m, b.sizeChart, g.category),
});

/** A piece can be bought through the seller's own page, or ordered from them on WhatsApp. */
export const canBuy = (g: { productUrl: string | null }, b: Pick<Brand, "whatsapp" | "wallet" | "billing">) => !!(g.productUrl || b.whatsapp) && canSell(b);
export const isFeatured = (g: { featuredUntil: Date | null }, now = Date.now()) => !!g.featuredUntil && g.featuredUntil.getTime() > now;
/** Paid spots go first, keeping the order otherwise. */
export const featuredFirst = <T extends { g: { featuredUntil: Date | null } }>(rows: T[]) => { const now = Date.now(); return [...rows.filter((r) => isFeatured(r.g, now)), ...rows.filter((r) => !isFeatured(r.g, now))]; };
export const shopPath = (slug: string) => `/shop/${slug}`;

/** Most pieces sent to the browser at once. */
export const PAGE = 240;
/** Pieces on one page of the shop. */
export const PER = 24;

/** How long a brand that has just joined is shown ahead of the others. */
export const SPOTLIGHT_DAYS = 30;
const DAY = 86_400_000;
export const spotlightEnds = (b: Pick<Brand, "createdAt">) => new Date(b.createdAt.getTime() + SPOTLIGHT_DAYS * DAY);
export const isNewBrand = (b: Pick<Brand, "createdAt" | "billing">, now = Date.now()) => b.billing !== "house" && spotlightEnds(b).getTime() > now;
/** A brand's place in today's queue. It is reshuffled every day, so no brand is always first or always last. */
function turn(id: number, day: number) {
  let h = Math.imul(id ^ Math.imul(day, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
/**
 * One piece from each brand in turn, each brand's newest first, so one big catalogue cannot bury the others.
 * Brands that have just joined go before the rest.
 */
export function mixBrands<T extends { b: Pick<Brand, "id" | "createdAt" | "billing">; g: { id: number } }>(rows: T[], now = Date.now()): T[] {
  const by = new Map<number, T[]>(), day = Math.floor(now / DAY);
  for (const r of [...rows].sort((x, y) => y.g.id - x.g.id)) { const q = by.get(r.b.id); if (q) q.push(r); else by.set(r.b.id, [r]); }
  const queues = [...by.values()].sort(([x], [y]) => Number(isNewBrand(y.b, now)) - Number(isNewBrand(x.b, now)) || turn(x.b.id, day) - turn(y.b.id, day)), out: T[] = [];
  for (let i = 0; out.length < rows.length; i++) for (const q of queues) if (q[i]) out.push(q[i]);
  return out;
}

/** A brand as shoppers see it: its name, a few pictures, and what it sells. */
export type Shop = { slug: string; name: string; about: string | null; isNew: boolean; count: number; from: number | null; kinds: string[]; images: string[] };
/** Every brand with something to show, in the order of the pieces given. */
export function shopsOf(rows: Row[]): Shop[] {
  const by = new Map<string, Shop>();
  for (const { g, b } of rows) {
    let s = by.get(b.slug);
    if (!s) by.set(b.slug, (s = { slug: b.slug, name: b.name, about: b.about, isNew: isNewBrand(b), count: 0, from: null, kinds: [], images: [] }));
    s.count++;
    if (s.images.length < 3) s.images.push(garmentUrl(g.image));
    if (!s.kinds.includes(g.category)) s.kinds.push(g.category);
    if (g.price != null) s.from = Math.min(s.from ?? Infinity, g.price / 100);
  }
  return [...by.values()];
}

/** What a shopper has narrowed the list to. `cap` is in rupees. */
export type Filter = { q?: string; kind?: string; brands?: string[]; cap?: number; tag?: string; sort?: string };
export type Facets = { kinds: Record<string, number>; brands: Record<string, number>; tags: Record<string, number> };
type Listed = { g: { id: number; title: string; tags: string; price: number | null; category: string; featuredUntil: Date | null }; b: Pick<Brand, "id" | "name" | "slug" | "createdAt" | "billing"> };
/** The pieces that match, in order, and how many there would be for each other choice. */
export function catalog<T extends Listed>(rows: T[], f: Filter): { rows: T[]; facets: Facets } {
  const tagsOf = (r: T) => r.g.tags.toLowerCase().split(",").map((t) => t.trim()).filter(Boolean);
  const mixed = mixBrands(rows), found = f.q ? searchClothes(mixed, f.q) : mixed;
  const tests = {
    kinds: (r: T) => !f.kind || r.g.category === f.kind,
    brands: (r: T) => !f.brands?.length || f.brands.includes(r.b.slug),
    tags: (r: T) => !f.tag || tagsOf(r).includes(f.tag),
    cap: (r: T) => !f.cap || (r.g.price != null && r.g.price <= f.cap * 100),
  };
  const but = (skip?: keyof typeof tests) => found.filter((r) => Object.entries(tests).every(([k, ok]) => k === skip || ok(r)));
  const tally = (list: T[], keys: (r: T) => string[]) => { const n: Record<string, number> = {}; for (const r of list) for (const k of new Set(keys(r))) n[k] = (n[k] ?? 0) + 1; return n; };
  // "New" is what the order already shows, so it is not offered as a style.
  const facets = { kinds: tally(but("kinds"), (r) => [r.g.category]), brands: tally(but("brands"), (r) => [r.b.slug]), tags: tally(but("tags"), (r) => tagsOf(r).filter((t) => !/^new\b/.test(t))) };
  const list = but(), price = (r: T, none: number) => r.g.price ?? none;
  if (f.sort === "new") list.sort((a, b) => b.g.id - a.g.id);
  else if (f.sort === "low") list.sort((a, b) => price(a, Infinity) - price(b, Infinity) || b.g.id - a.g.id);
  else if (f.sort === "high") list.sort((a, b) => price(b, -1) - price(a, -1) || b.g.id - a.g.id);
  else return { rows: featuredFirst(list), facets };
  return { rows: list, facets };
}

const STOP = new Set(["a", "an", "the", "for", "to", "in", "of", "and", "or", "with", "my", "me", "i", "something", "some", "want", "need", "show", "wear", "under", "below", "rs", "outfit", "clothes", "dress"]);
/** Plain word and budget search, used for quick search and when the AI stylist is unavailable. */
export function searchClothes<T extends { g: { title: string; tags: string; price: number | null; category: string }; b: { name: string } }>(rows: T[], q: string): T[] {
  const text = q.toLowerCase(), cap = text.match(/(?:under|below|less than|upto|up to)\s*(?:rs\.?|₹|inr)?\s*([\d,]+)(k)?/);
  const max = cap ? Number(cap[1].replace(/,/g, "")) * (cap[2] ? 1000 : 1) * 100 : Infinity;
  const words = text.replace(cap?.[0] ?? "", " ").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w));
  return rows.filter((r) => max === Infinity || (r.g.price != null && r.g.price <= max))
    .map((r) => { const hay = `${r.g.title} ${r.g.tags} ${r.b.name}`.toLowerCase(); return { r, n: words.filter((w) => hay.includes(w.replace(/s$/, ""))).length }; })
    .filter((x) => !words.length || x.n).sort((a, b) => b.n - a.n).map((x) => x.r);
}
