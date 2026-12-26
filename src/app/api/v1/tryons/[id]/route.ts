import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { requireApiBrand } from "@/lib/auth";
import { HttpError, ok, route } from "@/lib/http";
import { absolute } from "@/lib/site";
import { eraseTryons, publicTryon, settle } from "@/lib/tryon";

type Ctx = { params: Promise<{ id: string }> };
/** Only try-ons the brand started itself. Looks made in the wardrobe or pop-up belong to the shopper and are never shown to brands. */
async function own(req: Request, ctx: Ctx) {
  const b = await requireApiBrand(req);
  const [t] = await db.select().from(tryons).where(and(eq(tryons.publicId, (await ctx.params).id), eq(tryons.brandId, b.id), eq(tryons.source, "api")));
  if (!t || t.status === "deleted") throw new HttpError(404, "No try-on with this id.", "not_found");
  return t;
}
export const GET = route(async (req: Request, ctx: Ctx) => ok(absolute(publicTryon(await settle(await own(req, ctx))))));
export const DELETE = route(async (req: Request, ctx: Ctx) => { await eraseTryons([await own(req, ctx)]); return ok({ deleted: true }); });
