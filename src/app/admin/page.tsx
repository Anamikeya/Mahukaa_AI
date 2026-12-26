import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { AdminBrands } from "@/components/dash/Admin";
import { db } from "@/db";
import { brands, tryons, users } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { countGarments } from "@/lib/garments";
import { isLive, planOf } from "@/lib/plans";
import { usedBy } from "@/lib/tryon";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export default async function Page() {
  if (!(await getUser())?.isAdmin) notFound();
  const rows = await db.select({ b: brands, email: users.email }).from(brands).innerJoin(users, eq(users.id, brands.ownerId)).orderBy(desc(sql`${brands.status} = 'pending'`), desc(brands.id));
  const [[day], [people], list] = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(tryons).where(and(gte(tryons.createdAt, new Date(new Date().getTime() - 86_400_000)), ne(tryons.status, "failed"))),
    db.select({ n: sql<number>`count(*)` }).from(users),
    Promise.all(rows.map(async ({ b, email }) => ({ id: b.id, name: b.name, website: b.website, email, status: b.status, plan: `${planOf(b).name}, ${b.billing}${isLive(b) ? "" : ", ended"}`, tryons: `${await usedBy(b)} of ${planOf(b).tryons}`, clothes: await countGarments(b.id) }))),
  ]);
  return <main className="wrap py-10"><h1 className="text-3xl">Admin</h1><p className="mb-6 text-muted">{Number(people.n)} accounts. {Number(day.n)} try-ons in the last 24 hours, out of a daily stop at {process.env.TRYON_DAILY_BUDGET ?? 300}.</p><AdminBrands rows={list} /></main>;
}
