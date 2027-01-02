/** The kinds of thing a wardrobe holds. Used by the site, the dashboard and the AI, so it lives in one place. */
export const KINDS = ["full", "top", "bottom", "shoes", "jewel", "extra"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND: Record<string, string> = { full: "Full outfit", top: "Top", bottom: "Bottom", shoes: "Shoes", jewel: "Jewellery", extra: "Accessory" };
export const KIND_PLURAL: Record<string, string> = { full: "Outfits", top: "Tops", bottom: "Bottoms", shoes: "Shoes", jewel: "Jewellery", extra: "Accessories" };
export const isClothing = (kind: string) => kind === "full" || kind === "top" || kind === "bottom";

/** The most pieces one picture is asked to hold. Small pieces get lost or mixed up beyond this. */
export const MAX_PIECES = 10;

/** What is needed to know where a piece goes. Its title and tags say what it is; the category alone only says "jewellery". */
export type Placeable = { category: string; title?: string; tags?: string[] | string };
/** Places for the smaller pieces. Each holds one piece, so earrings, a necklace and bangles can be worn together. */
const PLACES: Record<"jewel" | "extra", [spot: string, RegExp][]> = {
  jewel: [
    ["forehead", /\b(maang|mang|matha ?patti|tikka|teeka|passa|jhoomar|borla)/i],
    ["ears", /\b(ear ?-?rings?|ear ?cuffs?|jhumk|jhumar|chand ?bali|bali(s|yan)?\b|studs?\b|danglers?|hoops?\b|kaan)/i],
    ["nose", /\b(nose|nath\b|nathni|nathiya)/i],
    ["neck", /\b(neck|choker|chain|pendant|mangal ?sutra|haar\b|rani ?haar|mala\b|hasli|thushi|lariat|locket)/i],
    ["wrist", /\b(bangle|bracelet|kada\b|kadas\b|kara\b|chooda|chura\b|kangan|(?<!ear[ -]?)cuffs?\b|hath ?phool|haath ?phool)/i],
    ["fingers", /\b(finger|(?<!(ear|nose|toe)[ -]?)rings?\b)/i],
    ["ankles", /\b(anklet|payal|pajeb|toe)/i],
    ["hair", /\b(hair|juda|gajra|tiara)/i],
  ],
  extra: [
    ["drape", /\b(dupatta|scar(f|ves)|stole|shawl|chunni|odhni|chunari)/i],
    ["bag", /\b(bag|clutch|purse|potli|tote|sling|backpack|handbag|wallet)/i],
    ["waist", /\b(belt|kamar ?band|kamarbandh|waist)/i],
    ["watch", /\b(watch|smartwatch)/i],
    ["eyes", /\b(sunglass|glasses|shades|spectacles|goggles)/i],
    ["head", /\b(hat|cap|turban|pagdi|safa|beanie|headband)\b/i],
  ],
};
export const SPOT: Record<string, string> = { full: "Outfit", top: "Top", bottom: "Bottom", shoes: "Feet", forehead: "Forehead", ears: "Ears", nose: "Nose", neck: "Neck", wrist: "Wrists", fingers: "Fingers", ankles: "Ankles", hair: "Hair", jewel: "Jewellery", drape: "Dupatta", bag: "Bag", waist: "Waist", watch: "Watch", eyes: "Eyes", head: "Head", extra: "Accessory" };

/** Every place a piece takes up. A necklace set with earrings takes the neck and the ears. */
export function spotsOf(p: Placeable): string[] {
  const list = PLACES[p.category as keyof typeof PLACES];
  if (!list) return [p.category];
  const find = (text: string) => list.map(([spot, re]) => ({ spot, at: text.search(re) })).filter((x) => x.at >= 0);
  // The title decides. Tags are only a second chance, because sellers fill them with other words too.
  const title = (p.title ?? "").replace(/_/g, " "), named = find(title), found = named.length ? named : find([p.tags ?? ""].flat().join(" ").replace(/,/g, " ")).slice(0, 1);
  if (!found.length) return [p.category];
  if (p.category === "jewel" && /\b(set|with|and)\b|[&+,]/i.test(title)) return found.map((x) => x.spot);
  return [found.reduce((a, b) => (b.at > a.at ? b : a)).spot]; // a "chain bracelet" is a bracelet: the last word names the thing
}
export function samePlace(a: Placeable, b: Placeable) { const there = spotsOf(b); return spotsOf(a).some((s) => there.includes(s)); }
/** Whether two pieces cannot be worn together. A full outfit also takes the place of a top and a bottom. */
export function clash(a: Placeable, b: Placeable) {
  const half = (c: string) => c === "top" || c === "bottom";
  if ((a.category === "full" && half(b.category)) || (b.category === "full" && half(a.category))) return true;
  return samePlace(a, b);
}
/** Puts a piece on. Whatever was in its place comes off. Null when the look is already full. */
export function wearWith<T extends Placeable>(worn: T[], p: T): T[] | null {
  const next = [...worn.filter((x) => !clash(x, p)), p];
  return next.length > MAX_PIECES ? null : next;
}

/**
 * How a shopper can ask for a piece to be worn. The first choice is what happens when they say nothing. Left and right are the
 * shopper's own, and the words for the image model also say which side of the picture that is.
 */
export type Way = { id: string; label: string; say: string };
const side = (s: "left" | "right") => `the customer's own ${s} (the ${s === "left" ? "right" : "left"} side of the picture when they face the camera)`;
const sides = (label: string, say: (where: string) => string): Way[] => (["left", "right"] as const).map((s) => ({ id: s, label: `${label} ${s}`, say: say(side(s)) }));
const NONE = { id: "", label: "As it looks best", say: "" };
const WAYS: Record<string, Way[]> = {
  drape: [NONE, { id: "left", label: "On my left shoulder", say: `Draped over one shoulder only: ${side("left")}, falling in front and behind.` }, { id: "right", label: "On my right shoulder", say: `Draped over one shoulder only: ${side("right")}, falling in front and behind.` }, { id: "both", label: "Over both shoulders", say: "Draped over both shoulders with the two ends hanging in front." }, { id: "neck", label: "Around my neck", say: "Worn around the neck, with both ends behind the shoulders." }, { id: "head", label: "Over my head", say: "Draped over the head like a veil, with the face fully visible." }],
  top: [NONE, { id: "in", label: "Tucked in", say: "Tucked in at the waist." }, { id: "out", label: "Left out", say: "Worn untucked, its hem hanging over the waist." }],
  bag: [NONE, { id: "hand", label: "In my hand", say: "Held in one hand by its handle or body." }, { id: "shoulder", label: "On my shoulder", say: "Hanging from one shoulder." }, { id: "cross", label: "Across my body", say: "Worn across the body on its strap." }],
  wrist: [NONE, ...sides("Only on my", (w) => `Worn only on one wrist: ${w}. The other wrist stays bare of it.`), { id: "both", label: "On both wrists", say: "Worn on both wrists." }],
  watch: [NONE, ...sides("On my", (w) => `Worn on one wrist: ${w}.`)],
  fingers: [NONE, ...sides("On my", (w) => `Worn on one hand: ${w}.`)],
};
export const waysOf = (p: Placeable): Way[] => WAYS[spotsOf(p)[0]] ?? [];
export const wayOf = (p: Placeable, id?: string | null) => (id ? waysOf(p).find((w) => w.id === id) : undefined);

/** Pieces that can be worn together in one look, in the order they are put on. Null when two of them want the same place. */
export function outfit<T extends Placeable>(items: T[]): T[] | null {
  if (!items.length || items.length > MAX_PIECES || items.some((a, i) => items.slice(i + 1).some((b) => clash(a, b)))) return null;
  return [...items].sort((a, b) => KINDS.indexOf(a.category as Kind) - KINDS.indexOf(b.category as Kind));
}
