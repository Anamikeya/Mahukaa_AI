import { stylist } from "@/lib/ai";
import { getUser } from "@/lib/auth";
import { mixBrands, piece, searchClothes } from "@/lib/closet";
import { clientIp, ok, route, throttle } from "@/lib/http";
import { publicClothes } from "@/lib/tryon";

/** ?brand= &category= &q= . With &ask=1 the AI stylist reads q as a sentence. */
export const GET = route(async (req: Request) => {
  const s = new URL(req.url).searchParams, q = (s.get("q") ?? "").trim().slice(0, 200), u = await getUser();
  let rows = mixBrands(await publicClothes()).filter((r) => (!s.get("brand") || r.b.slug === s.get("brand")) && (!s.get("category") || r.g.category === s.get("category")));
  let reply: string | null = null;
  if (q) {
    const plain = searchClothes(rows, q);
    let ai = null;
    if (s.get("ask")) {
      throttle(`ask:${await clientIp()}`, 12, 600);
      const pool = [...new Set([...plain, ...rows])].slice(0, 200);
      ai = await stylist(q, pool.map((r, n) => ({ n, text: `${r.g.title} | ${r.g.category} | ${r.g.tags}${r.g.price == null ? "" : ` | ₹${r.g.price / 100}`}` })));
      if (ai) { rows = ai.ids.map((n) => pool[n]); reply = ai.reply; }
    }
    if (!ai) rows = plain;
  }
  return ok({ pieces: rows.slice(0, 60).map((r) => piece(r, u?.measurements)), total: rows.length, reply });
});
