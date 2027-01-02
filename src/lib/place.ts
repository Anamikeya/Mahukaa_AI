import { spotsOf, type Placeable } from "./kinds";

/** A point on the body, in the picture's own pixels. Numbered the way MediaPipe numbers them. */
export type Dot = { x: number; y: number };
/** Where to lay a cut-out. `half` uses only one side of it: a photo of earrings usually shows the pair. */
export type Box = { x: number; y: number; w: number; h: number; half?: "left" | "right" };
const mid = (a: Dot, b: Dot): Dot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const gap = (a: Dot, b: Dot) => Math.hypot(a.x - b.x, a.y - b.y);

/** The body's main measures. Someone turned to the side still gets a believable shoulder width. */
export function frame(p: Dot[]) {
  const neck = mid(p[11], p[12]), hips = mid(p[23], p[24]), feet = mid(p[27], p[28]), torso = Math.max(1, gap(neck, hips));
  return { neck, hips, feet, torso, wide: Math.max(gap(p[11], p[12]), torso * 0.5), head: Math.max(gap(p[7], p[8]), torso * 0.24) };
}
/** Draw order: what lies underneath comes first. */
const ORDER = ["bottom", "full", "top", "shoes", "ankles", "waist", "drape", "neck", "ears", "nose", "forehead", "hair", "eyes", "head", "wrist", "watch", "fingers", "jewel", "extra", "bag"];
export const layerOf = (p: Placeable) => ORDER.indexOf(spotsOf(p)[0]);

/**
 * Where a cut-out `w` by `h` goes on a body. `from` is the body in the product photo, when a model wears the piece there:
 * the clothes are then stretched from that body onto this one.
 */
export function placeOn(piece: Placeable & { way?: string }, p: Dot[], cut: { x: number; y: number; w: number; h: number }, from?: Dot[]): Box[] {
  const f = frame(p), tall = cut.h / cut.w, kind = piece.category, way = piece.way;
  const at = (c: Dot, w: number, drop = 0.5): Box => ({ x: c.x - w / 2, y: c.y - w * tall * drop, w, h: w * tall }); // drop: the share of it above the point
  if (from && (kind === "full" || kind === "top" || kind === "bottom")) {
    const o = frame(from), a = kind === "bottom" ? f.hips : f.neck, b = kind === "bottom" ? o.hips : o.neck, sx = f.wide / o.wide;
    const len = kind === "bottom" ? (f.feet.y - f.hips.y) / Math.max(1, o.feet.y - o.hips.y) : kind === "full" ? (f.feet.y - f.neck.y) / Math.max(1, o.feet.y - o.neck.y) : f.torso / o.torso;
    const sy = Math.min(sx * 1.35, Math.max(sx * 0.75, len));
    return [{ x: a.x + (cut.x - b.x) * sx, y: a.y + (cut.y - b.y) * sy, w: cut.w * sx, h: cut.h * sy }];
  }
  // One photo of a pair, half for each side. The person's right is on the picture's left.
  const pair = (right: Dot, left: Dot, w: number, drop: number): Box[] => cut.w / cut.h > 0.6 ? ([[right, "left"], [left, "right"]] as const).map(([c, half]) => ({ x: c.x - w / 2, y: c.y - w * tall * 2 * drop, w, h: w * tall * 2, half })) : [right, left].map((c) => at(c, w, drop));
  const fit = (c: Dot, w: number, most: number, drop = 0) => at(c, Math.min(w, most / tall), drop); // never taller than its part of the body
  const hang = (c: Dot, to: number): Box => { const h = to - c.y, w = Math.min(f.wide * 2.1, Math.max(f.wide * 1.1, h / tall)); return { x: c.x - w / 2, y: c.y, w, h }; }; // from here down to the feet
  // A mirror or camera shows the person's left on the picture's right; the numbered points already allow for that.
  const on = (left: number, right: number, both: boolean) => (way === "left" ? [p[left]] : way === "right" ? [p[right]] : both ? [p[left], p[right]] : [p[left]]);
  return spotsOf(piece).slice(0, 1).flatMap((spot): Box[] => {
    switch (spot) {
      case "top": return [fit({ x: f.neck.x, y: f.neck.y - f.torso * 0.12 }, f.wide * 1.75, f.torso * 1.7)];
      case "bottom": return [hang({ x: f.hips.x, y: f.hips.y - f.torso * 0.2 }, f.feet.y)];
      case "full": return [hang({ x: f.neck.x, y: f.neck.y - f.torso * 0.12 }, f.feet.y)];
      case "shoes": return pair({ x: p[28].x, y: p[28].y + f.torso * 0.13 }, { x: p[27].x, y: p[27].y + f.torso * 0.13 }, f.wide * 0.3, 0.5);
      case "ankles": return on(27, 28, true).map((c) => at(c, f.wide * 0.3));
      case "ears": { const out = f.head * 0.08; return pair({ x: p[8].x - out, y: p[8].y }, { x: p[7].x + out, y: p[7].y }, f.head * 0.34, 0); }
      case "nose": return [at(p[0], f.head * 0.2)];
      case "forehead": { const eyes = mid(p[2], p[5]); return [at({ x: eyes.x, y: eyes.y - f.head * 0.38 }, f.head * 0.32)]; }
      case "hair": return [at({ x: p[0].x, y: p[0].y - f.head * 0.95 }, f.head * 0.7)];
      case "head": return [at({ x: p[0].x, y: p[0].y - f.head * 0.75 }, f.head * 1.35, 0.7)];
      case "eyes": return [at(mid(p[2], p[5]), f.head * 1.05)];
      case "neck": case "jewel": return [at({ x: f.neck.x, y: f.neck.y - f.torso * 0.1 }, f.wide * 0.52, 0.1)];
      case "wrist": return on(15, 16, true).map((c) => at(c, f.wide * 0.27));
      case "watch": return on(15, 16, false).map((c) => at(c, f.wide * 0.24));
      case "fingers": return on(19, 20, false).map((c) => at(c, f.wide * 0.16));
      case "waist": return [at({ x: f.hips.x, y: f.hips.y - f.torso * 0.22 }, f.wide * 0.95)];
      case "drape": {
        const long = f.torso * 1.75, strip = (c: Dot): Box => ({ x: c.x - f.wide * 0.25, y: c.y - f.torso * 0.08, w: f.wide * 0.5, h: long }); // cloth hangs as long as it likes, whatever its folded shape
        if (way === "both") return [strip(p[11]), strip(p[12])];
        if (way === "head") return [fit({ x: p[0].x, y: p[0].y - f.head }, f.wide * 1.1, long)];
        return [way === "neck" ? fit({ x: f.neck.x, y: f.neck.y - f.torso * 0.12 }, f.wide * 0.9, f.torso) : strip(way === "right" ? p[12] : p[11])];
      }
      case "bag": return [way === "shoulder" || way === "cross" ? at({ x: p[23].x + f.wide * 0.35, y: p[23].y }, f.wide * 0.65) : at(p[15], f.wide * 0.65, 0.1)];
      default: return [at({ x: p[16].x, y: p[16].y }, f.wide * 0.5)];
    }
  });
}
