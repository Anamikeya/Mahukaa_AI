import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands, garments, photos, tryons } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { read } from "@/lib/storage";
import { publicClothes, publicTryon, shopperLimit, startTryon, usedToday } from "@/lib/tryon";

export const maxDuration = 180;

export const GET = route(async () => {
  const u = await requireUser();
  const rows = await db.select({ t: tryons, g: garments, b: brands }).from(tryons).innerJoin(garments, eq(garments.id, tryons.garmentId)).innerJoin(brands, eq(brands.id, tryons.brandId))
    .where(and(eq(tryons.userId, u.id), eq(tryons.status, "completed"))).orderBy(desc(tryons.id)).limit(100);
  return ok({ looks: rows.map(({ t, g, b }) => ({ ...publicTryon(t), saved: t.saved, title: g.title, brand: b.name, garment: g.publicId, buy: !!g.productUrl && g.status === "active" })), left: Math.max(0, shopperLimit() - await usedToday({ userId: u.id })) });
});

const Start = z.object({ garment: z.string().max(32), photo: z.string().max(32).optional(), look: z.string().max(32).optional() }).refine((d) => !d.photo !== !d.look, "Choose a photo first.");
/** Tries clothes on a saved photo, or on top of an earlier look to mix pieces. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  throttle(`look:${u.id}`, 8, 60);
  const d = await body(req, Start);
  const garment = (await publicClothes()).find((r) => r.g.publicId === d.garment)?.g;
  if (!garment) throw new HttpError(404, "This piece is no longer available.", "not_found");

  const [photo] = d.photo ? await db.select().from(photos).where(and(eq(photos.publicId, d.photo), eq(photos.userId, u.id))) : [];
  const [base] = d.look ? await db.select().from(tryons).where(and(eq(tryons.publicId, d.look), eq(tryons.userId, u.id), eq(tryons.status, "completed"))) : [];
  const file = photo?.file ?? base?.result;
  if (!file) throw new HttpError(404, "We could not find that photo. Please choose it again.", "not_found");

  // The same photo in the same clothes was already made: show it again for free.
  const [same] = await db.select().from(tryons).where(and(eq(tryons.userId, u.id), eq(tryons.garmentId, garment.id), eq(tryons.status, "completed"), photo ? and(eq(tryons.photoId, photo.id), isNull(tryons.baseId)) : eq(tryons.baseId, base.id))).orderBy(desc(tryons.id)).limit(1);
  if (same) return ok({ look: publicTryon(same), reused: true });
  const t = await startTryon({ garment, person: await read("private", file), source: "wardrobe", userId: u.id, photoId: photo?.id ?? base?.photoId ?? undefined, baseId: base?.id, ip: await clientIp() });
  return ok({ look: publicTryon(t), left: Math.max(0, shopperLimit() - await usedToday({ userId: u.id })) }, 202);
});
