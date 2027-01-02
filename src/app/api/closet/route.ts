import { getUser } from "@/lib/auth";
import { catalog, featuredFirst, PAGE, PER, piece } from "@/lib/closet";
import { clientIp, ok, route, throttle } from "@/lib/http";
import { style } from "@/lib/stylist";
import { publicClothes } from "@/lib/tryon";

/**
 * ?q= &brand= (one or more, with commas) &category= &tag= &cap= &sort=new|low|high . With &page= it answers one page at a time.
 * With &ask=1 the AI stylist reads q as a sentence.
 */
export const GET = route(async (req: Request) => {
  const s = new URL(req.url).searchParams, is = (k: string, max = 200) => (s.get(k) ?? "").trim().slice(0, max), q = is("q"), ask = !!q && s.has("ask") && !!s.get("ask"), u = await getUser();
  const found = catalog(await publicClothes(), { q: ask ? "" : q, kind: is("category"), brands: is("brand", 2000).split(",").filter(Boolean), cap: Math.max(0, Number(is("cap")) || 0), tag: is("tag").toLowerCase(), sort: is("sort") });
  let rows = found.rows, reply: string | null = null;
  if (ask) {
    throttle(`ask:${await clientIp()}`, 15, 600);
    const r = await style([{ role: "user", text: q }], rows);
    rows = featuredFirst(r.rows); reply = r.reply;
  }
  const per = s.has("page") ? PER : PAGE, pages = Math.max(1, Math.ceil(rows.length / per)), page = Math.min(pages, Math.max(1, Math.floor(Number(s.get("page"))) || 1));
  return ok({ pieces: rows.slice((page - 1) * per, page * per).map((r) => piece(r, u?.measurements)), total: rows.length, page, pages, facets: found.facets, reply });
});
