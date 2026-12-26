import { z } from "zod";
import { requireBrand } from "@/lib/auth";
import { TONES, writePromo } from "@/lib/claude";
import { findGarment } from "@/lib/garments";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";

export const maxDuration = 60;
/** Writes a post a brand can publish with the try-on link for one of its pieces. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const brand = await requireBrand(), g = await findGarment(brand.id, (await ctx.params).id), { tone } = await body(req, z.object({ tone: z.enum(TONES) }));
  if (!g) throw new HttpError(404, "Not found", "not_found");
  throttle(`promo:${brand.id}`, 20, 600);
  const made = await writePromo({ title: g.title, brand: brand.name, tags: g.tags ? g.tags.split(",").slice(0, 6) : [], price: g.price == null ? null : g.price / 100 }, tone);
  const post = made ?? { caption: `${g.title}, new from ${brand.name}. See it on yourself before you buy: upload one photo and our AI shows you wearing it.`, hashtags: ["virtualtryon", "indianwear", "newarrivals"] };
  return ok({ caption: post.caption.slice(0, 600), hashtags: post.hashtags.slice(0, 6).map((h) => h.replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase()).filter(Boolean), ai: !!made });
});
