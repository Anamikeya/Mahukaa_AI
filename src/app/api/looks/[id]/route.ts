import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { assertSameOrigin, body, ok, route } from "@/lib/http";
import { eraseTryons, ownLook, publicTryon, settle } from "@/lib/tryon";

type Ctx = { params: Promise<{ id: string }> };
const own = async (ctx: Ctx) => ownLook((await ctx.params).id);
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
