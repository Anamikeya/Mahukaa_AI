import Link from "next/link";
import { and, desc, eq, gte, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clicks, garments, likes, tryons } from "@/db/schema";
import { pageBrand } from "@/lib/auth";
import { isNewBrand, spotlightEnds } from "@/lib/closet";
import { countGarments } from "@/lib/garments";
import { canSell, planOf, quotaStart } from "@/lib/plans";
import { siteUrl } from "@/lib/site";
import { garmentUrl } from "@/lib/storage";
import { usedBy } from "@/lib/tryon";

export default async function Page() {
  const { brand } = await pageBrand(), since = new Date(new Date().getTime() - 29 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const mine = and(eq(tryons.brandId, brand.id), ne(tryons.status, "failed"), gte(tryons.createdAt, since));
  const [used, count, days, top, buys, [shared], saves] = await Promise.all([
    usedBy(brand), countGarments(brand.id),
    db.select({ day: sql<string>`date_format(${tryons.createdAt}, '%Y-%m-%d')`, n: sql<number>`count(*)` }).from(tryons).where(mine).groupBy(sql`1`),
    db.select({ g: garments, n: sql<number>`count(*)` }).from(tryons).innerJoin(garments, eq(garments.id, tryons.garmentId)).where(and(mine, ne(tryons.source, "edit"), ne(garments.status, "deleted"))).groupBy(garments.id).orderBy(desc(sql`count(*)`)).limit(5),
    db.select({ id: clicks.garmentId, n: sql<number>`count(*)`, shared: sql<number>`sum(${clicks.source} = 'share')` }).from(clicks).where(and(eq(clicks.brandId, brand.id), gte(clicks.createdAt, since))).groupBy(clicks.garmentId),
    db.select({ n: sql<number>`count(*)`, views: sql<number>`coalesce(sum(${tryons.shareViews}), 0)` }).from(tryons).where(and(eq(tryons.brandId, brand.id), isNotNull(tryons.shareId))),
    db.select({ id: likes.garmentId, n: sql<number>`count(*)` }).from(likes).innerJoin(garments, eq(garments.id, likes.garmentId)).where(and(eq(garments.brandId, brand.id), ne(garments.status, "deleted"))).groupBy(likes.garmentId),
  ]);
  const limit = planOf(brand).tryons, by = new Map(days.map((d) => [d.day, Number(d.n)]));
  const series = Array.from({ length: 30 }, (_, i) => { const day = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10); return { day, n: by.get(day) ?? 0 }; });
  const max = Math.max(1, ...series.map((s) => s.n)), total = series.reduce((s, d) => s + d.n, 0), buyTotal = buys.reduce((s, b) => s + Number(b.n), 0), shareBuys = buys.reduce((s, b) => s + Number(b.shared), 0), saved = saves.reduce((s, b) => s + Number(b.n), 0);
  const nice = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="grid gap-6">
      <h1 className="text-3xl">Overview</h1>
      {!count && <section className="rounded-2xl bg-blush p-6"><h2 className="text-2xl">Start with your clothes</h2><p className="my-2">Add a few pieces, then place Try on on your site.</p><Link href="/dashboard/clothes" className="btn">Add clothes</Link></section>}
      {!canSell(brand) && <p role="alert" className="rounded-xl bg-[#fdeceb] p-4 text-[#8c1410]">Your Buy buttons are switched off because your wallet has run out. <Link href="/dashboard/wallet" className="underline">Add money</Link> to switch them back on.</p>}
      {count > 0 && <section className="rounded-2xl bg-white p-6">
        <h2 className="text-2xl">Your shop</h2>
        {brand.status === "approved" && brand.inWardrobe ? <><p className="text-muted">Your own page with every piece, ready to try on and buy. Put this link in your Instagram bio, WhatsApp status or on a card.</p><p className="mt-3 flex flex-wrap items-center gap-3"><a className="link break-all" href={`/shop/${brand.slug}`} target="_blank" rel="noopener">{siteUrl()}/shop/{brand.slug}</a></p>{isNewBrand(brand) && <p className="mt-3 rounded-lg bg-blush px-3 py-2">You are in the new brand spotlight at the top of the Shop until {nice(spotlightEnds(brand).toISOString())}. Add your best photos now, so shoppers see them first.</p>}</>
          : <p className="text-muted">{brand.status === "approved" ? "Turn on “Show my clothes in the public wardrobe” in Settings to get your shop page." : "Your shop page opens as soon as we have reviewed your brand."}</p>}
        {!brand.whatsapp && !brand.website && <p className="mt-3 rounded-lg bg-blush px-3 py-2">Shoppers cannot buy yet. <Link href="/dashboard/settings" className="link">Add your WhatsApp number</Link> so they can order from you.</p>}
        {brand.whatsapp && <p className="mt-3 text-[.95rem] text-muted">Pieces without a link to buy are ordered on WhatsApp, on +{brand.whatsapp}.</p>}
      </section>}
      <section className="grid gap-6 rounded-2xl bg-white p-6 md:grid-cols-3">
        <div><h2 className="font-sans text-base text-muted">Try-ons used this period</h2><p className="display text-4xl">{used.toLocaleString("en-IN")} <span className="text-xl text-muted">of {limit.toLocaleString("en-IN")}</span></p><meter className="mt-2 w-full" min={0} max={limit} high={limit * 0.85} value={used} aria-label="Try-ons used" /><p className="text-[.95rem] text-muted">Since {nice(quotaStart(brand).toISOString())}</p></div>
        <div><h2 className="font-sans text-base text-muted">Buy presses, last 30 days</h2><p className="display text-4xl">{buyTotal.toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">Shoppers sent to your site or WhatsApp</p></div>
        <div><h2 className="font-sans text-base text-muted">Clothes on the rail</h2><p className="display text-4xl">{count.toLocaleString("en-IN")}</p><Link href="/dashboard/clothes" className="link text-[.95rem]">Manage clothes</Link></div>
      </section>
      <section className="grid gap-6 rounded-2xl bg-white p-6 md:grid-cols-3">
        <div><h2 className="font-sans text-base text-muted">Looks shoppers are sharing</h2><p className="display text-4xl">{Number(shared.n).toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">Seen {Number(shared.views).toLocaleString("en-IN")} times by their friends</p></div>
        <div><h2 className="font-sans text-base text-muted">Buy presses from shared looks</h2><p className="display text-4xl">{shareBuys.toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">Last 30 days, included in the total above</p></div>
        <div><h2 className="font-sans text-base text-muted">Saved for later</h2><p className="display text-4xl">{saved.toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">Hearts on your clothes right now</p></div>
      </section>
      <section className="rounded-2xl bg-white p-6">
        <h2 className="text-2xl">Try-ons per day</h2><p className="text-muted">{total.toLocaleString("en-IN")} in the last 30 days, on the wardrobe, your site and the API</p>
        <div className="mt-5 flex h-40 items-end gap-0.5 border-b border-line sm:gap-1" role="img" aria-label={`Try-ons per day for 30 days. ${total} in total, highest ${max} in a day.`}>{series.map((s) => <div key={s.day} title={`${nice(s.day)}: ${s.n}`} className="group flex h-full flex-1 items-end"><div className="w-full rounded-t bg-brand group-hover:bg-brass" style={{ height: s.n ? `max(4px, ${(s.n / max) * 100}%)` : 0 }} /></div>)}</div>
        <div className="mt-1 flex justify-between text-[.95rem] text-muted"><span>{nice(series[0].day)}</span><span>Busiest day: {total ? max : 0}</span><span>{nice(series[29].day)}</span></div>
      </section>
      {top.length > 0 && <section className="rounded-2xl bg-white p-6"><h2 className="mb-3 text-2xl">Most tried on</h2><table className="w-full text-left"><thead className="text-muted"><tr><th className="font-normal">Piece</th><th className="text-right font-normal">Try-ons</th><th className="text-right font-normal">Saved</th><th className="text-right font-normal">Buy presses</th></tr></thead><tbody>{top.map(({ g, n }) => <tr key={g.id} className="border-t border-line"><td className="flex items-center gap-3 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={garmentUrl(g.image)} alt="" className="h-14 w-11 rounded object-cover object-top" />{g.title}</td><td className="text-right tabular-nums">{Number(n)}</td><td className="text-right tabular-nums">{Number(saves.find((b) => b.id === g.id)?.n ?? 0)}</td><td className="text-right tabular-nums">{Number(buys.find((b) => b.id === g.id)?.n ?? 0)}</td></tr>)}</tbody></table></section>}
    </div>
  );
}
