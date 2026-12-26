import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { requireGuest } from "@/lib/auth";
import { HttpError, ok, route } from "@/lib/http";
import { eraseTryons, publicTryon, settle } from "@/lib/tryon";

type Ctx = { params: Promise<{ id: string }> };
async function own(req: Request, ctx: Ctx) {
  const g = await requireGuest(req);
  const [t] = await db.select().from(tryons).where(and(eq(tryons.publicId, (await ctx.params).id), eq(tryons.guestId, g.guestId), ne(tryons.status, "deleted")));
  if (!t) throw new HttpError(404, "Not found", "not_found");
  return t;
}
export const GET = route(async (req: Request, ctx: Ctx) => ok(publicTryon(await settle(await own(req, ctx)))));
export const DELETE = route(async (req: Request, ctx: Ctx) => { await eraseTryons([await own(req, ctx)]); return ok({ deleted: true }); });
