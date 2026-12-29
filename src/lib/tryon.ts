import "server-only";
import { after } from "next/server";
import { and, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { brands, garments, photos, tryons, type Brand, type Garment, type Tryon } from "@/db/schema";
import { BUSY, briefGarment, dress, provider, type Made } from "./ai";
import { newId, requireUser } from "./auth";
import { HttpError } from "./http";
import { isLive, planOf, quotaStart } from "./plans";
import { read, remove, save, signedUrl } from "./storage";

const DAY = 86_400_000, STUCK = 5 * 60_000;
export const shopperLimit = () => Math.max(1, Number(process.env.SHOPPER_DAILY_LIMIT ?? 10));
const platformLimit = () => Math.max(1, Number(process.env.TRYON_DAILY_BUDGET ?? 300));

export async function usedBy(brand: Brand) {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(tryons).where(and(eq(tryons.brandId, brand.id), gte(tryons.createdAt, quotaStart(brand)), ne(tryons.status, "failed")));
  return Number(r.n);
}
export async function usedToday(who: { userId?: number; guestId?: string }) {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(tryons).where(and(who.userId ? eq(tryons.userId, who.userId) : eq(tryons.guestId, who.guestId!), gte(tryons.createdAt, new Date(Date.now() - DAY)), ne(tryons.status, "failed")));
  return Number(r.n);
}

type Start = { garment: Garment; extras?: Garment[]; userId?: number; guestId?: string; photoId?: number; baseId?: number; ip?: string } & ({ source: "wardrobe" | "widget" | "api"; person: Buffer } | { source: "edit"; make: () => Promise<Made> });

/** Checks every limit, records the try-on, and makes the image after the response has been sent. */
export async function startTryon(a: Start): Promise<Tryon> {
  if ((a.userId || a.guestId) && (await usedToday(a)) >= shopperLimit()) throw new HttpError(429, `You have used all ${shopperLimit()} try-ons for today. They refill tomorrow.`, "daily_limit");
  if (a.source === "widget" && a.ip) {
    // Clearing the browser gives a new guest, so the address has a looser cap. Mobile networks share addresses.
    const [r] = await db.select({ n: sql<number>`count(*)` }).from(tryons).where(and(eq(tryons.ip, a.ip), gte(tryons.createdAt, new Date(Date.now() - DAY)), ne(tryons.status, "failed")));
    if (Number(r.n) >= shopperLimit() * 5) throw new HttpError(429, "Try-on is very busy on your network today. Please try again tomorrow.", "daily_limit");
  }
  const publicId = newId();
  const row = await db.transaction(async (tx) => {
    // Locking the brand row makes simultaneous requests count one after another, so a limit cannot be overshot.
    const [brand] = await tx.select().from(brands).where(eq(brands.id, a.garment.brandId)).for("update");
    const forShopper = a.source !== "api";
    if (!brand || !isLive(brand)) throw new HttpError(402, forShopper ? "Try-on is paused for this brand right now." : "Your plan is not active. Choose a plan in the dashboard.", "plan_inactive");
    const count = async (w: ReturnType<typeof and>) => Number((await tx.select({ n: sql<number>`count(*)` }).from(tryons).where(w))[0].n);
    if (await count(and(eq(tryons.brandId, brand.id), gte(tryons.createdAt, quotaStart(brand)), ne(tryons.status, "failed"))) >= planOf(brand).tryons) {
      // The plan is used up, so this one comes out of the extra try-ons the seller bought, if any.
      if (brand.bonusTryons > 0) await tx.update(brands).set({ bonusTryons: sql`${brands.bonusTryons} - 1` }).where(eq(brands.id, brand.id));
      else throw new HttpError(402, forShopper ? "This brand's try-ons are used up for this month. Please try another brand." : "You have used all the try-ons in your plan for this month. Add extra try-ons from your wallet.", "quota_used");
    }
    if (await count(and(gte(tryons.createdAt, new Date(Date.now() - DAY)), ne(tryons.status, "failed"))) >= platformLimit()) {
      console.error("TRYON_DAILY_BUDGET reached"); throw new HttpError(503, BUSY, "busy");
    }
    await tx.insert(tryons).values({ publicId, brandId: brand.id, garmentId: a.garment.id, source: a.source, userId: a.userId, guestId: a.guestId, photoId: a.photoId, baseId: a.baseId, ip: a.ip, extras: a.extras?.length ? a.extras.map((g) => g.id) : null, demo: provider() === "mock" });
    return (await tx.select().from(tryons).where(eq(tryons.publicId, publicId)))[0];
  });
  after(async () => {
    try {
      const made = a.source === "edit" ? await a.make() : await wear([a.garment, ...(a.extras ?? [])], a.person, !!a.baseId);
      await finish(row, made);
    } catch (e) { console.error("tryon", e); await finish(row, { error: BUSY }); }
    void purge().catch((e) => console.error("purge", e));
  });
  return row;
}

/** Reads the product's description the first time it is tried on, then dresses the person in it. */
async function wear(pieces: Garment[], person: Buffer, layered: boolean) {
  return dress(person, await Promise.all(pieces.map(async (g) => {
    const image = await read("garments", g.image);
    let brief = g.brief;
    if (!brief && provider() !== "mock" && (brief = await briefGarment(image, g.category))) await db.update(garments).set({ brief }).where(and(eq(garments.id, g.id), eq(garments.image, g.image)));
    return { image, category: g.category, brief };
  })), { layered });
}

async function finish(t: Tryon, made: { image: Buffer } | { error: string }) {
  const mine = and(eq(tryons.id, t.id), eq(tryons.status, "processing"));
  if ("error" in made) { await db.update(tryons).set({ status: "failed", error: made.error }).where(mine); return; }
  const file = `${t.publicId}-look.jpg`;
  await save("private", file, await sharp(made.image).jpeg({ quality: 90 }).toBuffer());
  const [r] = await db.update(tryons).set({ status: "completed", result: file }).where(mine);
  if (!r.affectedRows) await remove("private", file); // deleted or timed out meanwhile
}

/** The signed-in person's own look or edit. */
export async function ownLook(publicId: string) {
  const u = await requireUser();
  const [t] = await db.select().from(tryons).where(and(eq(tryons.publicId, publicId), eq(tryons.userId, u.id), ne(tryons.status, "deleted")));
  if (!t) throw new HttpError(404, "Not found", "not_found");
  return t;
}

/** Every piece worn in a look: its own, then what it was added to. A later piece replaces an earlier one of the same type. */
export async function wornIn(t: Tryon) {
  const worn: { g: Garment; b: Brand }[] = [];
  for (let at: Tryon | undefined = t, i = 0; at && i < 4; i++) {
    const [r] = await db.select({ g: garments, b: brands }).from(garments).innerJoin(brands, eq(brands.id, garments.brandId)).where(eq(garments.id, at.garmentId));
    if (r && !worn.some((w) => w.g.category === r.g.category)) worn.push(r);
    if (at.extras?.length) for (const x of await db.select({ g: garments, b: brands }).from(garments).innerJoin(brands, eq(brands.id, garments.brandId)).where(inArray(garments.id, at.extras))) if (!worn.some((w) => w.g.category === x.g.category)) worn.push(x);
    if (!r || r.g.category === "full" || !at.baseId) break;
    [at] = await db.select().from(tryons).where(eq(tryons.id, at.baseId));
  }
  return worn;
}

/** A restart can leave a try-on unfinished; give up on it so the shopper is not left waiting. */
export async function settle(t: Tryon): Promise<Tryon> {
  if (t.status !== "processing" || Date.now() - t.createdAt.getTime() < STUCK) return t;
  await finish(t, { error: "This took too long. Please try again." });
  return (await db.select().from(tryons).where(eq(tryons.id, t.id)))[0];
}
export const publicTryon = (t: Tryon) => ({ id: t.publicId, status: t.status, image_url: t.result ? signedUrl(t.result) : null, error: t.error });

/** Removes images but keeps the bare rows, so they still count toward limits and brand totals. */
export async function eraseTryons(rows: Tryon[]) {
  if (!rows.length) return;
  // Changes made in the editor go with the look they belong to.
  const known = new Set(rows.map((r) => r.id));
  rows = [...rows, ...(await db.select().from(tryons).where(and(inArray(tryons.baseId, [...known]), eq(tryons.source, "edit"), ne(tryons.status, "deleted")))).filter((r) => !known.has(r.id))];
  await remove("private", ...rows.map((r) => r.result));
  await db.update(tryons).set({ status: "deleted", result: null, saved: false, ip: null, layers: null, shareId: null }).where(inArray(tryons.id, rows.map((r) => r.id)));
}
/** Looks made without an account are removed after 7 days. Wardrobe looks stay until the shopper deletes them. */
export async function purge() {
  await eraseTryons(await db.select().from(tryons).where(and(isNull(tryons.userId), eq(tryons.status, "completed"), lt(tryons.createdAt, new Date(Date.now() - 7 * DAY)))).limit(100));
}
export async function erasePhotos(userId: number, photoPublicId?: string) {
  const rows = await db.select().from(photos).where(and(eq(photos.userId, userId), photoPublicId ? eq(photos.publicId, photoPublicId) : undefined));
  await remove("private", ...rows.map((r) => r.file));
  if (rows.length) await db.delete(photos).where(inArray(photos.id, rows.map((r) => r.id)));
  return rows.length;
}

/** Clothes shoppers can see: active, from approved brands with a live plan. */
export async function publicClothes() {
  const rows = await db.select({ g: garments, b: brands }).from(garments).innerJoin(brands, eq(brands.id, garments.brandId))
    .where(and(eq(garments.status, "active"), eq(brands.status, "approved"), eq(brands.inWardrobe, true)));
  return rows.filter((r) => isLive(r.b));
}
