import "server-only";
import type { Brand, Measurements } from "@/db/schema";
import { canSell } from "./plans";
import { suggestSize, type SizeAdvice } from "./size";
import { garmentUrl } from "./storage";
import { publicClothes } from "./tryon";

export type Piece = { id: string; title: string; brand: string; brandSlug: string; category: string; tags: string[]; price: number | null; image: string; buy: boolean; featured: boolean; size: SizeAdvice | null };
type Row = Awaited<ReturnType<typeof publicClothes>>[number];

export const piece = ({ g, b }: Row, m?: Measurements | null): Piece => ({
  id: g.publicId, title: g.title, brand: b.name, brandSlug: b.slug, category: g.category, tags: g.tags ? g.tags.split(",") : [], price: g.price == null ? null : g.price / 100,
  image: garmentUrl(g.image), buy: canBuy(g, b), featured: isFeatured(g), size: suggestSize(m, b.sizeChart, g.category),
});

/** A piece can be bought through the seller's own page, or ordered from them on WhatsApp. */
export const canBuy = (g: { productUrl: string | null }, b: Pick<Brand, "whatsapp" | "wallet" | "billing">) => !!(g.productUrl || b.whatsapp) && canSell(b);
export const isFeatured = (g: { featuredUntil: Date | null }, now = Date.now()) => !!g.featuredUntil && g.featuredUntil.getTime() > now;
/** Paid spots go first, keeping the order otherwise. */
export const featuredFirst = <T extends { g: { featuredUntil: Date | null } }>(rows: T[]) => { const now = Date.now(); return [...rows.filter((r) => isFeatured(r.g, now)), ...rows.filter((r) => !isFeatured(r.g, now))]; };
export const shopPath = (slug: string) => `/shop/${slug}`;

/** Most pieces sent to the browser at once. */
export const PAGE = 240;

/** Takes turns between brands, newest first, so one big catalogue cannot bury the others. */
export function mixBrands<T extends { b: { id: number }; g: { id: number } }>(rows: T[]): T[] {
  const by = new Map<number, T[]>();
  for (const r of [...rows].sort((x, y) => y.g.id - x.g.id)) by.set(r.b.id, [...(by.get(r.b.id) ?? []), r]);
  const queues = [...by.values()], out: T[] = [];
  for (let i = 0; out.length < rows.length; i++) for (const q of queues) if (q[i]) out.push(q[i]);
  return out;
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
