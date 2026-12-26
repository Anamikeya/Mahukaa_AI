import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";
import { eraseTryons, publicTryon, settle } from "@/lib/tryon";

type Ctx = { params: Promise<{ id: string }> };
async function own(ctx: Ctx) {
  const u = await requireUser();
  const [t] = await db.select().from(tryons).where(and(eq(tryons.publicId, (await ctx.params).id), eq(tryons.userId, u.id), ne(tryons.status, "deleted")));
  if (!t) throw new HttpError(404, "Not found", "not_found");
  return t;
}
export const GET = route(async (_req: Request, ctx: Ctx) => ok({ look: publicTryon(await settle(await own(ctx))) }));
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const t = await own(ctx), { saved } = await body(req, z.object({ saved: z.boolean() }));
  await db.update(tryons).set({ saved }).where(eq(tryons.id, t.id));
  return ok({ saved });
});
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  await eraseTryons([await own(ctx)]);
  return ok({ ok: true });
});
