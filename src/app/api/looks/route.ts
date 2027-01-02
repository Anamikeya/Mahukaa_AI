import { canBuy, piece } from "@/lib/closet";
import { MAX_PIECES, outfit, samePlace, wayOf } from "@/lib/kinds";
import { and, desc, eq, isNull, ne, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands, garments, photos, tryons, likes, type Garment } from "@/db/schema";
import { provider } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { siteUrl } from "@/lib/site";
import { garmentUrl, read } from "@/lib/storage";
import { leftFor, publicClothes, holdMs, publicTryon, startTryon } from "@/lib/tryon";

export const maxDuration = 180;

export const GET = route(async () => {
  const u = await requireUser();
  const rows = await db.select({ t: tryons, g: garments, b: brands }).from(tryons).innerJoin(garments, eq(garments.id, tryons.garmentId)).innerJoin(brands, eq(brands.id, tryons.brandId))
    .where(and(eq(tryons.userId, u.id), eq(tryons.status, "completed"), ne(tryons.source, "edit"))).orderBy(desc(tryons.id)).limit(100);
  const mine = new Map((await db.select({ id: photos.id, publicId: photos.publicId }).from(photos).where(eq(photos.userId, u.id))).map((p) => [p.id, p.publicId]));
  const byId = new Map(rows.map((r) => [r.t.id, r])), extraIds = [...new Set(rows.flatMap((r) => r.t.extras ?? []))];
  const extra = new Map((extraIds.length ? await db.select().from(garments).where(inArray(garments.id, extraIds)) : []).map((g) => [g.id, g]));
  // Only what is on sale right now gets a price and a Buy button.
  const sale = new Map(rows.length ? (await publicClothes()).map((r) => [r.g.id, piece(r)]) : []);
  /** Everything worn in a look: its own piece, then what it was added to. A later piece replaces an earlier one of the same type. */
  const items = (r: (typeof rows)[number]) => {
    const worn: { id: string; title: string; category: string; image: string; price: number | null; buy: boolean }[] = [];
    for (let at: typeof r | undefined = r; at; at = at.t.baseId ? byId.get(at.t.baseId) : undefined) {
      const { g } = at;
      for (const x of [g, ...(at.t.extras ?? []).map((id) => extra.get(id)).filter((e) => !!e)]) if (!worn.some((w) => samePlace(w, x))) worn.push({ id: x.publicId, title: x.title, category: x.category, image: garmentUrl(x.image), price: sale.get(x.id)?.price ?? null, buy: !!sale.get(x.id)?.buy });
      if (g.category === "full") break;
    }
    return worn;
  };
  return ok({ looks: rows.map((r) => ({ ...publicTryon(r.t), saved: r.t.saved, edited: !!r.t.layers?.layers.length, share: r.t.shareId && `${siteUrl()}/s/${r.t.shareId}`, title: r.g.title, brand: r.b.name, garment: r.g.publicId, buy: canBuy(r.g, r.b) && r.g.status === "active", photo: (r.t.photoId && mine.get(r.t.photoId)) || null, items: items(r) })), ...await leftFor(u.id) });
});

const Start = z.object({ garment: z.string().max(32).optional(), garments: z.array(z.string().max(32)).min(1).max(MAX_PIECES).optional(), ways: z.record(z.string().max(32), z.string().max(12)).optional(), photo: z.string().max(32).optional(), look: z.string().max(32).optional(), credit: z.boolean().optional() }).refine((d) => !d.photo !== !d.look, "Choose a photo first.").refine((d) => !d.garment !== !d.garments, "Choose what to try on.");
/** Tries clothes on a saved photo, or on top of an earlier look to mix pieces. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  throttle(`look:${u.id}`, 8, 60);
  const d = await body(req, Start);
  // Several pieces (an outfit, shoes, jewellery) are worn in one picture and count as one try-on.
  const all = await publicClothes(), ids = d.garments ?? [d.garment!], found = ids.map((id) => all.find((r) => r.g.publicId === id)?.g);
  if (found.some((g) => !g)) throw new HttpError(404, ids.length > 1 ? "One of these pieces is no longer available." : "This piece is no longer available.", "not_found");
  const worn = outfit(found as Garment[]);
  if (!worn) throw new HttpError(400, "These pieces cannot be worn together. Choose one for each place, and a full outfit instead of a top and bottom.", "clash");
  const [garment, ...extras] = worn, key = (x?: number[] | null) => [...(x ?? [])].sort().join();
  const ways = Object.fromEntries(worn.flatMap((g) => { const w = wayOf(g, d.ways?.[g.publicId]); return w ? [[String(g.id), w.id]] : []; })), how = (w?: Record<string, string> | null) => Object.entries(w ?? {}).map((e) => e.join(":")).sort().join();

  const [photo] = d.photo ? await db.select().from(photos).where(and(eq(photos.publicId, d.photo), eq(photos.userId, u.id))) : [];
  const [base] = d.look ? await db.select().from(tryons).where(and(eq(tryons.publicId, d.look), eq(tryons.userId, u.id), eq(tryons.status, "completed"), ne(tryons.source, "edit"))) : [];
  const file = photo?.file ?? base?.result;
  if (!file) throw new HttpError(404, "We could not find that photo. Please choose it again.", "not_found");

  // The same photo in the same clothes was already made: show it again for free.
  const [same] = await db.select().from(tryons).where(and(eq(tryons.userId, u.id), eq(tryons.garmentId, garment.id), eq(tryons.status, "completed"), eq(tryons.demo, provider() === "mock"), ne(tryons.source, "edit"), photo ? and(eq(tryons.photoId, photo.id), isNull(tryons.baseId)) : eq(tryons.baseId, base.id))).orderBy(desc(tryons.id)).limit(20).then((r) => r.filter((t) => key(t.extras) === key(extras.map((g) => g.id)) && how(t.ways) === how(ways)));
  // Anything tried on goes into the shopper's own wardrobe, where they can remove it again.
  const keep = () => Promise.all(worn.map((g) => db.insert(likes).values({ userId: u.id, garmentId: g.id }).onDuplicateKeyUpdate({ set: { garmentId: g.id } })));
  if (same) { await keep(); return ok({ look: publicTryon(same), reused: true }); }
  const t = await startTryon({ credit: d.credit, garment, extras, ways, person: await read("private", file), source: "wardrobe", userId: u.id, photoId: photo?.id ?? base?.photoId ?? undefined, baseId: base?.id, ip: await clientIp() });
  await keep();
  return ok({ look: publicTryon(t), cancel_ms: holdMs(), ...await leftFor(u.id) }, 202);
});
