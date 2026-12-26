import "server-only";
import { after } from "next/server";
import { and, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { brands, garments, photos, tryons, type Brand, type Garment, type Tryon } from "@/db/schema";
import { BUSY, dress } from "./ai";
import { newId } from "./auth";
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

type Start = { garment: Garment; person: Buffer; source: "wardrobe" | "widget" | "api"; userId?: number; guestId?: string; photoId?: number; baseId?: number; ip?: string };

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
    if (await count(and(eq(tryons.brandId, brand.id), gte(tryons.createdAt, quotaStart(brand)), ne(tryons.status, "failed"))) >= planOf(brand).tryons)
      throw new HttpError(402, forShopper ? "This brand's try-ons are used up for this month. Please try another brand." : "You have used all the try-ons in your plan for this month.", "quota_used");
    if (await count(and(gte(tryons.createdAt, new Date(Date.now() - DAY)), ne(tryons.status, "failed"))) >= platformLimit()) {
      console.error("TRYON_DAILY_BUDGET reached"); throw new HttpError(503, BUSY, "busy");
    }
    await tx.insert(tryons).values({ publicId, brandId: brand.id, garmentId: a.garment.id, source: a.source, userId: a.userId, guestId: a.guestId, photoId: a.photoId, baseId: a.baseId, ip: a.ip });
    return (await tx.select().from(tryons).where(eq(tryons.publicId, publicId)))[0];
  });
  after(async () => {
    try {
      const made = await dress(a.person, await read("garments", a.garment.image), a.garment.category);
      await finish(row, made);
    } catch (e) { console.error("tryon", e); await finish(row, { error: BUSY }); }
    void purge().catch((e) => console.error("purge", e));
  });
  return row;
}

async function finish(t: Tryon, made: { image: Buffer } | { error: string }) {
  const mine = and(eq(tryons.id, t.id), eq(tryons.status, "processing"));
  if ("error" in made) { await db.update(tryons).set({ status: "failed", error: made.error }).where(mine); return; }
  const file = `${t.publicId}-look.jpg`;
  await save("private", file, await sharp(made.image).jpeg({ quality: 90 }).toBuffer());
  const [r] = await db.update(tryons).set({ status: "completed", result: file }).where(mine);
  if (!r.affectedRows) await remove("private", file); // deleted or timed out meanwhile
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
  await remove("private", ...rows.map((r) => r.result));
  await db.update(tryons).set({ status: "deleted", result: null, saved: false, ip: null }).where(inArray(tryons.id, rows.map((r) => r.id)));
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
