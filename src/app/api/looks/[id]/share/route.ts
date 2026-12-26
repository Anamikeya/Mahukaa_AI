import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { newId } from "@/lib/auth";
import { assertSameOrigin, HttpError, ok, route } from "@/lib/http";
import { siteUrl } from "@/lib/site";
import { ownLook } from "@/lib/tryon";

type Ctx = { params: Promise<{ id: string }> };
const mine = async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const t = await ownLook((await ctx.params).id);
  if (t.status !== "completed" || t.source === "edit") throw new HttpError(404, "Not found", "not_found");
  return t;
};
/** Makes a public page for this one look. Only the shopper can do this, and they can undo it. */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const t = await mine(req, ctx), shareId = t.shareId ?? newId().slice(0, 20);
  if (!t.shareId) await db.update(tryons).set({ shareId }).where(eq(tryons.id, t.id));
  return ok({ url: `${siteUrl()}/s/${shareId}` });
});
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  await db.update(tryons).set({ shareId: null }).where(eq(tryons.id, (await mine(req, ctx)).id));
  return ok({ ok: true });
});
