import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";
import { PAID } from "@/lib/plans";

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  if (!(await requireUser()).isAdmin) throw new HttpError(404, "Not found", "not_found");
  const { housePlan, status } = await body(req, z.object({ status: z.enum(["pending", "approved", "suspended"]).optional(), housePlan: z.enum(PAID).optional() }).refine((d) => d.status || d.housePlan, "Nothing to change"));
  await db.update(brands).set({ ...(status && { status }), ...(housePlan && { plan: housePlan, billing: "house" }) }).where(eq(brands.id, Number((await ctx.params).id)));
  return ok({ ok: true });
});
