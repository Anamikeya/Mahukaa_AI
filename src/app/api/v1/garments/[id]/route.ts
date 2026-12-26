import { requireApiBrand } from "@/lib/auth";
import { deleteGarment, findGarment, GarmentPatch, patchGarment, publicGarment } from "@/lib/garments";
import { body, HttpError, ok, route } from "@/lib/http";
import { absolute } from "@/lib/site";

type Ctx = { params: Promise<{ id: string }> };
async function own(req: Request, ctx: Ctx) {
  const g = await findGarment((await requireApiBrand(req)).id, decodeURIComponent((await ctx.params).id));
  if (!g) throw new HttpError(404, "No clothes with this id or SKU.", "not_found");
  return g;
}
export const GET = route(async (req: Request, ctx: Ctx) => ok(absolute(publicGarment(await own(req, ctx)))));
export const PATCH = route(async (req: Request, ctx: Ctx) => { const g = await own(req, ctx); return ok(absolute(publicGarment(await patchGarment(g, await body(req, GarmentPatch, 14_500_000))))); });
export const DELETE = route(async (req: Request, ctx: Ctx) => { await deleteGarment(await own(req, ctx)); return ok({ deleted: true }); });
