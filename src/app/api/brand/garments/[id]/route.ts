import { requireBrand } from "@/lib/auth";
import { deleteGarment, findGarment, GarmentPatch, patchGarment, publicGarment } from "@/lib/garments";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };
async function own(ctx: Ctx) {
  const g = await findGarment((await requireBrand()).id, (await ctx.params).id);
  if (!g) throw new HttpError(404, "Not found", "not_found");
  return g;
}
export const PATCH = route(async (req: Request, ctx: Ctx) => { assertSameOrigin(req); const g = await own(ctx); return ok({ garment: publicGarment(await patchGarment(g, await body(req, GarmentPatch))) }); });
export const DELETE = route(async (req: Request, ctx: Ctx) => { assertSameOrigin(req); await deleteGarment(await own(ctx)); return ok({ ok: true }); });
