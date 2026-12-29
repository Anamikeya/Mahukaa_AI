import "server-only";
import { stylist } from "./ai";
import { hasClaude, styleChat } from "./claude";
import { searchClothes } from "./closet";
import type { publicClothes } from "./tryon";

type Row = Awaited<ReturnType<typeof publicClothes>>[number];
export type Turn = { role: "user" | "assistant"; text: string };
const KIND: Record<string, string> = { full: "full outfit", top: "top", bottom: "bottom", shoes: "shoes", jewel: "jewellery", extra: "accessory" };

/** The stylist's answer to a chat: Claude when it is set up, then Gemini, then plain word search. */
export async function style(turns: Turn[], rows: Row[]): Promise<{ reply: string; rows: Row[]; ideas: string[] }> {
  // Oldest first, so the list reads the same from one message to the next and stays cached.
  const pool = [...rows].sort((a, b) => a.g.id - b.g.id).slice(-400), last = turns.findLast((t) => t.role === "user")?.text ?? "";
  const line = (r: Row) => `${r.g.title} | ${KIND[r.g.category] ?? r.g.category} | ${r.g.tags}${r.g.price == null ? "" : ` | ₹${r.g.price / 100}`} | ${r.b.name}`;
  const chosen = (ids: number[]) => [...new Set(ids)].map((n) => pool[n - 1]).filter(Boolean).slice(0, 12);
  if (hasClaude()) {
    const r = await styleChat(turns, pool.map((p, i) => `${i + 1} | ${line(p)}`).join("\n"));
    if (r) return { reply: r.reply.slice(0, 600), rows: chosen(r.picks), ideas: r.ideas.slice(0, 3).map((s) => s.slice(0, 60)) };
  }
  const g = await stylist(last, pool.map((p, i) => ({ n: i + 1, text: line(p) })));
  if (g) return { reply: g.reply, rows: chosen(g.ids), ideas: [] };
  const found = searchClothes(rows, last).slice(0, 12);
  if (found.length) return { reply: `Here ${found.length === 1 ? "is 1 piece" : `are ${found.length} pieces`} for “${last.slice(0, 80)}”.`, rows: found, ideas: [] };
  // Nothing matched the words, so show something rather than a dead end.
  return { reply: "I could not match that exactly, so here are a few new arrivals. Try a colour, an occasion or a budget.", rows: rows.slice(0, 6), ideas: ["Something festive", "Under ₹2,000", "Show me tops"] };
}
