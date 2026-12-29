import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { garments, likes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { piece } from "@/lib/closet";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";
import { publicClothes } from "@/lib/tryon";

/** A shopper's own wardrobe: the pieces they kept, newest first. Pieces they try on are added for them. */
export const GET = route(async () => {
  const u = await requireUser();
  const [mine, all] = await Promise.all([db.select({ id: garments.publicId }).from(likes).innerJoin(garments, eq(garments.id, likes.garmentId)).where(and(eq(likes.userId, u.id), eq(garments.status, "active"))).orderBy(desc(likes.id)), publicClothes()]);
  const rows = new Map(all.map((r) => [r.g.publicId, r]));
  return ok({ ids: mine.map((r) => r.id), pieces: mine.flatMap((r) => { const x = rows.get(r.id); return x ? [piece(x, u.measurements)] : []; }) });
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
/** Empties the wardrobe. Looks already made are kept. */
export const DELETE = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  await db.delete(likes).where(eq(likes.userId, u.id));
  return ok({ ok: true });
});
