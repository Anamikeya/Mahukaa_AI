import { getUser } from "@/lib/auth";
import { featuredFirst, mixBrands, PAGE, piece, searchClothes } from "@/lib/closet";
import { clientIp, ok, route, throttle } from "@/lib/http";
import { style } from "@/lib/stylist";
import { publicClothes } from "@/lib/tryon";

/** ?brand= &category= &q= . With &ask=1 the AI stylist reads q as a sentence. */
export const GET = route(async (req: Request) => {
  const s = new URL(req.url).searchParams, q = (s.get("q") ?? "").trim().slice(0, 200), u = await getUser();
  let rows = mixBrands(await publicClothes()).filter((r) => (!s.get("brand") || r.b.slug === s.get("brand")) && (!s.get("category") || r.g.category === s.get("category")));
  let reply: string | null = null;
  if (q) {
    const plain = searchClothes(rows, q);
    if (s.get("ask")) {
      throttle(`ask:${await clientIp()}`, 15, 600);
      const r = await style([{ role: "user", text: q }], rows);
      rows = r.rows; reply = r.reply;
    } else rows = plain;
  }
  rows = featuredFirst(rows);
  return ok({ pieces: rows.slice(0, PAGE).map((r) => piece(r, u?.measurements)), total: rows.length, reply });
});
