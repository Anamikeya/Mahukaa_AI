import "server-only";
import { ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands } from "@/db/schema";

/** Brands that have joined, not counting our own, which are billed outside the platform. */
export async function joinedBrands() {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(brands).where(ne(brands.billing, "house"));
  return Number(r.n);
}
