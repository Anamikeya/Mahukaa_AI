import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, clicks, garments } from "@/db/schema";
import { canBuy } from "@/lib/closet";
import { clientIp } from "@/lib/http";
import { FEES } from "@/lib/plans";
import { siteUrl } from "@/lib/site";

/**
 * Counts a "Buy" press, then sends the shopper to the seller's own page, or to a WhatsApp chat with the order already written.
 * The seller pays a small fee for it from their wallet; the shopper pays nothing. The same shopper pressing again within a day is free.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const [r] = await db.select({ g: garments, b: brands }).from(garments).innerJoin(brands, eq(brands.id, garments.brandId)).where(and(eq(garments.publicId, (await ctx.params).id), eq(garments.status, "active")));
  if (!r || !canBuy(r.g, r.b)) return new Response("This product is no longer available.", { status: 404 });
  const { g, b } = r, price = g.price == null ? "" : ` (₹${(g.price / 100).toLocaleString("en-IN")})`;
  const to = g.productUrl ?? `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Hi ${b.name}, I would like to order: ${g.title}${price}${g.sku ? `, code ${g.sku}` : ""}.\n${siteUrl()}/tryon?piece=${g.publicId}`)}`;
  const visitor = createHash("sha256").update(`${await clientIp()}:${process.env.AUTH_SECRET}`).digest("hex").slice(0, 16);
  // One shopper cannot run up a seller's bill: a repeat press on the same piece is free, and so is anything past ten pieces a day.
  const today = await db.select({ garmentId: clicks.garmentId }).from(clicks).where(and(eq(clicks.brandId, b.id), eq(clicks.visitor, visitor), gte(clicks.createdAt, new Date(Date.now() - 86_400_000)))).limit(50);
  const fee = today.some((c) => c.garmentId === g.id) || today.length >= 10 || b.billing === "trial" || b.billing === "house" ? 0 : FEES.press * 100;
  await db.insert(clicks).values({ brandId: g.brandId, garmentId: g.id, fee, visitor, source: new URL(req.url).searchParams.get("from") === "share" ? "share" : "wardrobe" });
  if (fee) await db.update(brands).set({ wallet: sql`${brands.wallet} - ${fee}` }).where(eq(brands.id, b.id));
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
}
