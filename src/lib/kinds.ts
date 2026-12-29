/** The kinds of thing a wardrobe holds. Used by the site, the dashboard and the AI, so it lives in one place. */
export const KINDS = ["full", "top", "bottom", "shoes", "jewel", "extra"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND: Record<string, string> = { full: "Full outfit", top: "Top", bottom: "Bottom", shoes: "Shoes", jewel: "Jewellery", extra: "Accessory" };
export const KIND_PLURAL: Record<string, string> = { full: "Outfits", top: "Tops", bottom: "Bottoms", shoes: "Shoes", jewel: "Jewellery", extra: "Accessories" };
export const isClothing = (kind: string) => kind === "full" || kind === "top" || kind === "bottom";

/**
 * Pieces that can be worn together in one look, in the order they are put on: one of each kind, and a full outfit
 * instead of a top and a bottom. Null when the pieces clash.
 */
export function outfit<T extends { category: string }>(items: T[]): T[] | null {
  const kinds = items.map((i) => i.category);
  if (!items.length || items.length > KINDS.length - 1 || new Set(kinds).size !== kinds.length) return null;
  if (kinds.includes("full") && (kinds.includes("top") || kinds.includes("bottom"))) return null;
  return [...items].sort((a, b) => KINDS.indexOf(a.category as Kind) - KINDS.indexOf(b.category as Kind));
}
