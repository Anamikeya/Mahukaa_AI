import { z } from "zod";
import { brandByKey, guestToken } from "@/lib/auth";
import { findGarment } from "@/lib/garments";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { isLive } from "@/lib/plans";
import { garmentUrl } from "@/lib/storage";

/** Opens the pop-up for one product. The pop-up keeps its first token while it moves between products, so it stays one guest. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  throttle(`widget:${await clientIp()}`, 60, 600);
  const { key, sku } = await body(req, z.object({ key: z.string().max(60), sku: z.string().max(100) }));
  const b = await brandByKey(key, "public");
  if (!b || !isLive(b)) throw new HttpError(403, "Try-on is not available on this site right now.", "plan_inactive");
  const g = await findGarment(b.id, sku);
  if (!g || g.status !== "active") throw new HttpError(404, "Try-on is not available for this product yet.", "not_found");
  return ok({ token: await guestToken(b.id), brand: b.name, garment: { id: g.publicId, title: g.title, image: garmentUrl(g.image) } });
});
