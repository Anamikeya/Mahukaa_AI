import { canBuy } from "@/lib/closet";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands, garments, photos, tryons } from "@/db/schema";
import { provider } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { siteUrl } from "@/lib/site";
import { garmentUrl, read } from "@/lib/storage";
import { publicClothes, publicTryon, shopperLimit, startTryon, usedToday } from "@/lib/tryon";

export const maxDuration = 180;

export const GET = route(async () => {
  const u = await requireUser();
  const rows = await db.select({ t: tryons, g: garments, b: brands }).from(tryons).innerJoin(garments, eq(garments.id, tryons.garmentId)).innerJoin(brands, eq(brands.id, tryons.brandId))
    .where(and(eq(tryons.userId, u.id), eq(tryons.status, "completed"), ne(tryons.source, "edit"))).orderBy(desc(tryons.id)).limit(100);
  const mine = new Map((await db.select({ id: photos.id, publicId: photos.publicId }).from(photos).where(eq(photos.userId, u.id))).map((p) => [p.id, p.publicId]));
  const byId = new Map(rows.map((r) => [r.t.id, r]));
  /** Everything worn in a look: its own piece, then what it was added to. A later piece replaces an earlier one of the same type. */
  const items = (r: (typeof rows)[number]) => {
    const worn: { id: string; title: string; category: string; image: string }[] = [];
    for (let at: typeof r | undefined = r; at; at = at.t.baseId ? byId.get(at.t.baseId) : undefined) {
      const { g } = at;
      if (!worn.some((w) => w.category === g.category)) worn.push({ id: g.publicId, title: g.title, category: g.category, image: garmentUrl(g.image) });
      if (g.category === "full") break;
    }
    return worn;
  };
  return ok({ looks: rows.map((r) => ({ ...publicTryon(r.t), saved: r.t.saved, edited: !!r.t.layers?.layers.length, share: r.t.shareId && `${siteUrl()}/s/${r.t.shareId}`, title: r.g.title, brand: r.b.name, garment: r.g.publicId, buy: canBuy(r.g, r.b) && r.g.status === "active", photo: (r.t.photoId && mine.get(r.t.photoId)) || null, items: items(r) })), left: Math.max(0, shopperLimit() - await usedToday({ userId: u.id })) });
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
  const [base] = d.look ? await db.select().from(tryons).where(and(eq(tryons.publicId, d.look), eq(tryons.userId, u.id), eq(tryons.status, "completed"), ne(tryons.source, "edit"))) : [];
  const file = photo?.file ?? base?.result;
  if (!file) throw new HttpError(404, "We could not find that photo. Please choose it again.", "not_found");

  // The same photo in the same clothes was already made: show it again for free.
  const [same] = await db.select().from(tryons).where(and(eq(tryons.userId, u.id), eq(tryons.garmentId, garment.id), eq(tryons.status, "completed"), eq(tryons.demo, provider() === "mock"), ne(tryons.source, "edit"), photo ? and(eq(tryons.photoId, photo.id), isNull(tryons.baseId)) : eq(tryons.baseId, base.id))).orderBy(desc(tryons.id)).limit(1);
  if (same) return ok({ look: publicTryon(same), reused: true });
  const t = await startTryon({ garment, person: await read("private", file), source: "wardrobe", userId: u.id, photoId: photo?.id ?? base?.photoId ?? undefined, baseId: base?.id, ip: await clientIp() });
  return ok({ look: publicTryon(t), left: Math.max(0, shopperLimit() - await usedToday({ userId: u.id })) }, 202);
});
