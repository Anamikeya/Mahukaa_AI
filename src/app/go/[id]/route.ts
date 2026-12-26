import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clicks, garments } from "@/db/schema";

/** Counts a "Buy" press, then sends the shopper to the brand's own page. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const [g] = await db.select().from(garments).where(and(eq(garments.publicId, (await ctx.params).id), eq(garments.status, "active")));
  if (!g?.productUrl) return new Response("This product is no longer available.", { status: 404 });
  await db.insert(clicks).values({ brandId: g.brandId, garmentId: g.id });
  return new Response(null, { status: 302, headers: { Location: g.productUrl, "Cache-Control": "no-store" } });
}
