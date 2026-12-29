import { isClothing } from "./kinds";
/** Body measurements each size is made for, in inches. */
export type SizeRow = { size: string; bust: number; waist: number; hip: number };
export type Body = { bust?: number; waist?: number; hip?: number };
export type SizeAdvice = { size: string; exact: boolean; note: string };

const PARTS = ["bust", "waist", "hip"] as const;

export const DEFAULT_CHART: SizeRow[] = [
  { size: "XS", bust: 32, waist: 26, hip: 35 }, { size: "S", bust: 34, waist: 28, hip: 37 }, { size: "M", bust: 36, waist: 30, hip: 39 },
  { size: "L", bust: 38, waist: 32, hip: 41 }, { size: "XL", bust: 40, waist: 34, hip: 43 }, { size: "XXL", bust: 42, waist: 36, hip: 45 },
];

/**
 * Suggests a size from the shopper's measurements and the brand's chart. Each size is scored on how far it is from the
 * body; being too tight costs three times as much as being the same amount too loose, because loose clothes can be
 * taken in. Returns null when nothing was measured or nothing would fit.
 */
export function suggestSize(body: Body | null | undefined, chart: SizeRow[], category: string): SizeAdvice | null {
  const parts = PARTS.filter((p) => body?.[p] && (category === "top" ? p !== "hip" : category === "bottom" ? p !== "bust" : true));
  if (!parts.length || !chart.length || !isClothing(category)) return null;
  const scored = chart.map((row) => {
    const gaps = parts.map((p) => ({ part: p, gap: row[p] - body![p]! })); // negative = tight
    return { row, gaps, cost: gaps.reduce((s, { gap }) => s + (gap < 0 ? -gap * 3 : gap), 0) };
  }).sort((a, b) => a.cost - b.cost);
  const best = scored[0];
  const tight = best.gaps.filter((g) => g.gap < -0.5), loose = best.gaps.filter((g) => g.gap > 2);
  if (tight.some((g) => g.gap < -2.5)) return null;
  const list = (g: typeof tight) => g.map((x) => x.part).join(" and ");
  const note = tight.length ? `May be snug at the ${list(tight)}` : loose.length ? `Roomy at the ${list(loose)}` : "Matches your measurements";
  return { size: best.row.size, exact: !tight.length && !loose.length, note };
}
