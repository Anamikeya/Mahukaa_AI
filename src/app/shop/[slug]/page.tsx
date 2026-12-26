import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Logo } from "@/components/ui";
import { canBuy, featuredFirst } from "@/lib/closet";
import { siteUrl } from "@/lib/site";
import { garmentUrl } from "@/lib/storage";
import { publicClothes } from "@/lib/tryon";

type Props = { params: Promise<{ slug: string }> };
const find = cache(async (slug: string) => featuredFirst((await publicClothes()).filter((r) => r.b.slug === slug).sort((a, b) => b.g.id - a.g.id)));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params, rows = await find(slug);
  if (!rows.length) return { title: "Shop not found", robots: { index: false } };
  const b = rows[0].b, description = b.about ?? `Try on clothes from ${b.name} on your own photo before you buy.`;
  return { title: b.name, description, alternates: { canonical: `/shop/${slug}` }, openGraph: { title: `${b.name} on Mahukaa AI`, description, images: [siteUrl() + garmentUrl(rows[0].g.image)] } };
}

/** A seller's own shop: every piece can be tried on and bought, with or without a website of their own. */
export default async function Page({ params }: Props) {
  const { slug } = await params, rows = await find(slug);
  if (!rows.length) notFound();
  const b = rows[0].b, rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
  return (
    <div className="min-h-dvh bg-cream pb-16">
      <header className="wrap flex min-h-16 items-center justify-between"><Logo /><Link href={`/tryon?brand=${slug}&view=closet`} className="btn">Open in wardrobe</Link></header>
      <main className="wrap pt-4">
        <div className="rounded-[2rem] bg-gradient-to-r from-blush to-white p-6 shadow-soft md:p-10">
          <p className="text-sm text-muted">Shop</p><h1 className="text-3xl font-bold md:text-5xl">{b.name}</h1>
          {b.about && <p className="mt-2 max-w-2xl text-lg">{b.about}</p>}
          <p className="mt-3 text-sm text-muted">{rows.length} {rows.length === 1 ? "piece" : "pieces"}. See any of them on your own photo before you buy.{!b.website && b.whatsapp && " Orders are placed with the seller on WhatsApp."}</p>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] lg:gap-5">{rows.map(({ g }) => (
          <li key={g.id} className="card !rounded-[2rem] p-3">
            <Link href={`/tryon?piece=${g.publicId}`} className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={garmentUrl(g.image)} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-3xl bg-blush/50 object-cover object-top" />
              <span className="display mt-3 block truncate px-1 font-semibold">{g.title}</span><span className="block px-1 text-sm text-muted">{g.price == null ? "Ask for price" : rupees(g.price)}</span>
            </Link>
            <div className="mt-3 grid grid-flow-col auto-cols-fr gap-2"><Link href={`/tryon?piece=${g.publicId}`} className="btn !min-h-11 !px-3 text-[.9rem]">Try it on</Link>{canBuy(g, b) && <a href={`/go/${g.publicId}`} target="_blank" rel="noopener" className="btn !min-h-11 !bg-cream !px-3 text-[.9rem] !text-brand">{g.productUrl ? "Buy" : "Order"}</a>}</div>
          </li>))}</ul>
      </main>
    </div>
  );
}
