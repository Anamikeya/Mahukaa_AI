import Link from "next/link";
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clicks, garments, tryons } from "@/db/schema";
import { pageBrand } from "@/lib/auth";
import { countGarments } from "@/lib/garments";
import { planOf, quotaStart } from "@/lib/plans";
import { garmentUrl } from "@/lib/storage";
import { usedBy } from "@/lib/tryon";

export default async function Page() {
  const { brand } = await pageBrand(), since = new Date(new Date().getTime() - 29 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const mine = and(eq(tryons.brandId, brand.id), ne(tryons.status, "failed"), gte(tryons.createdAt, since));
  const [used, count, days, top, buys] = await Promise.all([
    usedBy(brand), countGarments(brand.id),
    db.select({ day: sql<string>`date_format(${tryons.createdAt}, '%Y-%m-%d')`, n: sql<number>`count(*)` }).from(tryons).where(mine).groupBy(sql`1`),
    db.select({ g: garments, n: sql<number>`count(*)` }).from(tryons).innerJoin(garments, eq(garments.id, tryons.garmentId)).where(and(mine, ne(garments.status, "deleted"))).groupBy(garments.id).orderBy(desc(sql`count(*)`)).limit(5),
    db.select({ id: clicks.garmentId, n: sql<number>`count(*)` }).from(clicks).where(and(eq(clicks.brandId, brand.id), gte(clicks.createdAt, since))).groupBy(clicks.garmentId),
  ]);
  const limit = planOf(brand).tryons, by = new Map(days.map((d) => [d.day, Number(d.n)]));
  const series = Array.from({ length: 30 }, (_, i) => { const day = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10); return { day, n: by.get(day) ?? 0 }; });
  const max = Math.max(1, ...series.map((s) => s.n)), total = series.reduce((s, d) => s + d.n, 0), buyTotal = buys.reduce((s, b) => s + Number(b.n), 0);
  const nice = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="grid gap-6">
      <h1 className="text-3xl">Overview</h1>
      {!count && <section className="rounded-2xl bg-blush p-6"><h2 className="text-2xl">Start with your clothes</h2><p className="my-2">Add a few pieces, then place Try on on your site.</p><Link href="/dashboard/clothes" className="btn">Add clothes</Link></section>}
      <section className="grid gap-6 rounded-2xl bg-white p-6 md:grid-cols-3">
        <div><h2 className="font-sans text-base text-muted">Try-ons used this period</h2><p className="display text-4xl">{used.toLocaleString("en-IN")} <span className="text-xl text-muted">of {limit.toLocaleString("en-IN")}</span></p><meter className="mt-2 w-full" min={0} max={limit} high={limit * 0.85} value={used} aria-label="Try-ons used" /><p className="text-[.95rem] text-muted">Since {nice(quotaStart(brand).toISOString())}</p></div>
        <div><h2 className="font-sans text-base text-muted">Buy presses, last 30 days</h2><p className="display text-4xl">{buyTotal.toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">From the wardrobe to your site</p></div>
        <div><h2 className="font-sans text-base text-muted">Clothes on the rail</h2><p className="display text-4xl">{count.toLocaleString("en-IN")}</p><Link href="/dashboard/clothes" className="link text-[.95rem]">Manage clothes</Link></div>
      </section>
      <section className="rounded-2xl bg-white p-6">
        <h2 className="text-2xl">Try-ons per day</h2><p className="text-muted">{total.toLocaleString("en-IN")} in the last 30 days, on the wardrobe, your site and the API</p>
        <div className="mt-5 flex h-40 items-end gap-0.5 border-b border-line sm:gap-1" role="img" aria-label={`Try-ons per day for 30 days. ${total} in total, highest ${max} in a day.`}>{series.map((s) => <div key={s.day} title={`${nice(s.day)}: ${s.n}`} className="group flex h-full flex-1 items-end"><div className="w-full rounded-t bg-brand group-hover:bg-brass" style={{ height: s.n ? `max(4px, ${(s.n / max) * 100}%)` : 0 }} /></div>)}</div>
        <div className="mt-1 flex justify-between text-[.95rem] text-muted"><span>{nice(series[0].day)}</span><span>Busiest day: {total ? max : 0}</span><span>{nice(series[29].day)}</span></div>
      </section>
      {top.length > 0 && <section className="rounded-2xl bg-white p-6"><h2 className="mb-3 text-2xl">Most tried on</h2><table className="w-full text-left"><thead className="text-muted"><tr><th className="font-normal">Piece</th><th className="text-right font-normal">Try-ons</th><th className="text-right font-normal">Buy presses</th></tr></thead><tbody>{top.map(({ g, n }) => <tr key={g.id} className="border-t border-line"><td className="flex items-center gap-3 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={garmentUrl(g.image)} alt="" className="h-14 w-11 rounded object-cover object-top" />{g.title}</td><td className="text-right tabular-nums">{Number(n)}</td><td className="text-right tabular-nums">{Number(buys.find((b) => b.id === g.id)?.n ?? 0)}</td></tr>)}</tbody></table></section>}
    </div>
  );
}
