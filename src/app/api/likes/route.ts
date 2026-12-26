import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { garments, likes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";

/** The pieces a shopper has saved for later. */
export const GET = route(async () => {
  const u = await requireUser();
  return ok({ ids: (await db.select({ id: garments.publicId }).from(likes).innerJoin(garments, eq(garments.id, likes.garmentId)).where(and(eq(likes.userId, u.id), eq(garments.status, "active")))).map((r) => r.id) });
});
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser(), d = await body(req, z.object({ garment: z.string().max(32), on: z.boolean() }));
  const [g] = await db.select({ id: garments.id }).from(garments).where(and(eq(garments.publicId, d.garment), eq(garments.status, "active")));
  if (!g) throw new HttpError(404, "This piece is no longer available.", "not_found");
  if (d.on) await db.insert(likes).values({ userId: u.id, garmentId: g.id }).onDuplicateKeyUpdate({ set: { garmentId: g.id } });
  else await db.delete(likes).where(and(eq(likes.userId, u.id), eq(likes.garmentId, g.id)));
  return ok({ on: d.on });
});
