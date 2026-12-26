import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { and, eq, sql } from "drizzle-orm";
import { Logo } from "@/components/ui";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { canBuy } from "@/lib/closet";
import { isLive } from "@/lib/plans";
import { siteUrl } from "@/lib/site";
import { garmentUrl } from "@/lib/storage";
import { wornIn } from "@/lib/tryon";

type Props = { params: Promise<{ id: string }> };
const find = cache(async (id: string) => {
  const [t] = /^[a-f0-9]{20}$/.test(id) ? await db.select().from(tryons).where(and(eq(tryons.shareId, id), eq(tryons.status, "completed"))) : [];
  return t ? { t, worn: await wornIn(t) } : null;
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params, look = await find(id);
  if (!look) return { title: "This look is no longer shared", robots: { index: false } };
  const title = `${look.worn[0].g.title}, tried on with AI`, description = `See how it looks, then try it on yourself. From ${look.worn[0].b.name}.`;
  return { title, description, robots: { index: false }, openGraph: { title, description, images: [`${siteUrl()}/s/${id}/image`], type: "article" }, twitter: { card: "summary_large_image" } };
}

/** A look its owner chose to share. It shows the picture and where to buy each piece, and nothing about the person. */
export default async function Page({ params }: Props) {
  const { id } = await params, look = await find(id);
  if (!look) notFound();
  await db.update(tryons).set({ shareViews: sql`${tryons.shareViews} + 1` }).where(eq(tryons.id, look.t.id));
  const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`, first = look.worn[0];
  return (
    <div className="min-h-dvh bg-cream pb-16">
      <header className="wrap flex min-h-16 items-center justify-between"><Logo /><Link href={`/tryon?piece=${first.g.publicId}`} className="btn">Try it on yourself</Link></header>
      <main className="wrap grid max-w-4xl gap-8 pt-4 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] md:gap-12">
        <div className="relative overflow-hidden rounded-[2rem] bg-blush shadow-lift">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/s/${id}/image`} alt={`Someone wearing ${first.g.title}, made with AI`} className="block w-full" />
          <span className="glass absolute bottom-4 left-4 px-3 py-1 text-[.8rem] font-medium">AI preview</span>
        </div>
        <div className="content-center md:grid">
          <p className="text-sm text-muted">A look made with Mahukaa AI</p>
          <h1 className="mt-1 text-3xl font-bold md:text-4xl">{first.g.title}</h1>
          <ul className="mt-6 grid gap-3">{look.worn.map(({ g, b }) => { const sold = g.status === "active" && canBuy(g, b) && isLive(b); return (
            <li key={g.id} className="card flex items-center gap-4 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={garmentUrl(g.image)} alt="" className="h-20 w-16 rounded-2xl object-cover object-top" />
              <div className="min-w-0 flex-1"><p className="display truncate font-semibold">{g.title}</p><p className="text-sm text-muted">{b.name}{g.price != null && ` • ${rupees(g.price)}`}</p></div>
              {sold && <a href={`/go/${g.publicId}?from=share`} target="_blank" rel="noopener" className="btn">Buy</a>}
            </li>); })}</ul>
          <Link href={`/tryon?piece=${first.g.publicId}`} className="cta cta-main mt-6">See it on you</Link>
          <p className="mt-4 text-sm text-muted">This picture was made by AI from a photo, to show the style. Real fit and colour can differ.</p>
        </div>
      </main>
    </div>
  );
}
