import "server-only";
import { KINDS } from "./kinds";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { garments, type Brand, type Garment } from "@/db/schema";
import { newId } from "./auth";
import { HttpError } from "./http";
import { cleanGarment, fetchImage } from "./images";
import { planOf } from "./plans";
import { garmentUrl, remove, save } from "./storage";

const link = z.url({ protocol: /^https?$/, error: "must be a web link" }).max(500);
export const GarmentInput = z.object({
  sku: z.string().trim().min(1).max(100),
  title: z.string().trim().min(2).max(200),
  category: z.enum(KINDS).default("full"),
  /** Rupees. */
  price: z.number().min(0).max(10_000_000).nullish(),
  product_url: link.nullish(),
  tags: z.array(z.string().trim().max(40)).max(12).optional(),
  image_url: link.optional(),
  image_base64: z.string().max(14_000_000).optional(),
});
export const GarmentPatch = GarmentInput.partial().extend({ category: z.enum(KINDS).optional(), status: z.enum(["active", "hidden"]).optional() });
type Patch = z.infer<typeof GarmentPatch>;

export const publicGarment = (g: Garment) => ({
  id: g.publicId, sku: g.sku, title: g.title, category: g.category, tags: g.tags ? g.tags.split(",") : [], price: g.price == null ? null : g.price / 100,
  product_url: g.productUrl, image_url: garmentUrl(g.image), status: g.status, featured_until: g.featuredUntil && g.featuredUntil > new Date() ? g.featuredUntil.toISOString() : null,
});
const columns = (p: Patch) => ({
  ...(p.sku !== undefined && { sku: p.sku }), ...(p.title !== undefined && { title: p.title }), ...(p.category !== undefined && { category: p.category }),
  ...(p.price !== undefined && { price: p.price == null ? null : Math.round(p.price * 100) }), ...(p.product_url !== undefined && { productUrl: p.product_url }),
  ...(p.tags !== undefined && { tags: p.tags.map((t) => t.replace(/,/g, " ")).filter(Boolean).join(",").slice(0, 300) }), ...(p.status !== undefined && { status: p.status }),
});
async function storeImage(p: Patch, file?: Buffer) {
  const raw = file ?? (p.image_base64 ? Buffer.from(p.image_base64.replace(/^data:[^,]*,/, ""), "base64") : p.image_url ? await fetchImage(p.image_url) : null);
  return raw && save("garments", `${newId()}.webp`, await cleanGarment(raw));
}

export async function findGarment(brandId: number, idOrSku: string) {
  const live = and(eq(garments.brandId, brandId), ne(garments.status, "deleted"));
  const [byId] = await db.select().from(garments).where(and(live, eq(garments.publicId, idOrSku)));
  if (byId) return byId;
  const [bySku] = await db.select().from(garments).where(and(live, eq(garments.sku, idOrSku)));
  return bySku ?? null;
}
export const listGarments = (brandId: number, limit = 100, offset = 0) => db.select().from(garments).where(and(eq(garments.brandId, brandId), ne(garments.status, "deleted"))).orderBy(desc(garments.id)).limit(limit).offset(offset);
export async function countGarments(brandId: number) {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(garments).where(and(eq(garments.brandId, brandId), ne(garments.status, "deleted")));
  return Number(r.n);
}

/** Adds clothes, or updates them when the brand already has that SKU, so a catalogue sync can be re-run safely. */
export async function upsertGarment(brand: Brand, input: z.infer<typeof GarmentInput>, file?: Buffer) {
  const [old] = await db.select().from(garments).where(and(eq(garments.brandId, brand.id), eq(garments.sku, input.sku)));
  if (old) return { garment: await patchGarment(old, input, file), created: false };
  const max = planOf(brand).clothes;
  if (await countGarments(brand.id) >= max) throw new HttpError(402, `Your plan holds up to ${max} clothes. Upgrade or remove some first.`, "clothes_limit");
  const image = await storeImage(input, file);
  if (!image) throw new HttpError(400, "Add a photo: a file, image_url or image_base64.");
  const publicId = newId();
  try { await db.insert(garments).values({ ...columns(input), publicId, brandId: brand.id, title: input.title, category: input.category, image }); }
  catch (e) { await remove("garments", image); throw e; }
  return { garment: (await findGarment(brand.id, publicId))!, created: true };
}
export async function patchGarment(g: Garment, p: Patch, file?: Buffer) {
  if (p.sku && p.sku !== g.sku && (await db.select({ id: garments.id }).from(garments).where(and(eq(garments.brandId, g.brandId), eq(garments.sku, p.sku)))).length) throw new HttpError(409, "Another item already uses this code.", "sku_taken");
  const image = await storeImage(p, file);
  const set = { ...columns(p), ...(image && { image, brief: null }) };
  if (Object.keys(set).length) await db.update(garments).set(set).where(eq(garments.id, g.id));
  if (image) await remove("garments", g.image);
  return (await db.select().from(garments).where(eq(garments.id, g.id)))[0];
}
/** The row stays so past looks keep their name; the photo and product code are released. */
export async function deleteGarment(g: Garment) {
  await db.update(garments).set({ status: "deleted", sku: null }).where(eq(garments.id, g.id));
  await remove("garments", g.image);
}
