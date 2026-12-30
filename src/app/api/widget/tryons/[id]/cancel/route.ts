import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { requireGuest } from "@/lib/auth";
import { HttpError, ok, route } from "@/lib/http";
import { cancelTryon } from "@/lib/tryon";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const g = await requireGuest(req);
  const [t] = await db.select().from(tryons).where(and(eq(tryons.publicId, (await ctx.params).id), eq(tryons.guestId, g.guestId)));
  if (!t) throw new HttpError(404, "Not found", "not_found");
  await cancelTryon(t);
  return ok({ ok: true });
});
