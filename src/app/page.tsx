import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/Site";
import { mixBrands } from "@/lib/closet";
import { garmentUrl } from "@/lib/storage";
import { publicClothes } from "@/lib/tryon";

export const dynamic = "force-dynamic";
export default async function Home() {
  const rail = mixBrands(await publicClothes()).slice(0, 9);
  return (
    <>
      <SiteHeader dark />
      <main>
        <section className="on-dark overflow-hidden bg-night pb-14 pt-12 text-white md:pt-16">
          <div className="wrap grid justify-items-center gap-5 text-center">
            <h1 className="max-w-3xl text-[clamp(2.4rem,6vw,4.5rem)]">See it on you before you buy it</h1>
            <p className="max-w-xl text-xl text-blush">Add one photo. Open your wardrobe. Drag any outfit onto the mirror and it shows you wearing it.</p>
            <Link href="/tryon" className="btn btn-light !min-h-14 !px-9 text-lg">Open my wardrobe</Link>
          </div>
          {rail.length > 0 && <div className="mt-14" aria-hidden>
            <div className="h-2 bg-gradient-to-b from-[#f0cd90] to-[#8f6428]" />
            <ul className="flex justify-center gap-4 md:gap-7">{rail.map((r, i) => (
              <li key={r.g.id} className="sway w-36 shrink-0 md:w-48" style={{ animationDelay: `${-i * 0.7}s` }}>
                <svg viewBox="0 0 100 34" className="-mb-px block w-full" fill="none" stroke="#d3a45c" strokeWidth="1.8"><path d="M50 0v7c5 0 5 7 0 8L4 33h92L50 15" /></svg>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={garmentUrl(r.g.image)} alt="" className="aspect-[3/4] w-full rounded-b-lg object-cover object-top" />
              </li>))}</ul>
          </div>}
        </section>

        <section className="wrap grid gap-10 pt-16 md:grid-cols-3">
          {[["One photo, every outfit", "Your photo is saved to your account, so you add it once. Delete it whenever you like."], ["Ask for what you need", "Type “a winter wedding, under ₹3,000” and the stylist picks from every brand on the rail."], ["Find your size", "Enter your measurements once and see the closest size in each brand’s own chart."]].map(([t, d]) => <div key={t}><h2 className="text-2xl">{t}</h2><p className="mt-2 text-muted">{d}</p></div>)}
        </section>

        <section className="wrap mt-16"><div className="grid items-center gap-6 rounded-3xl bg-blush p-7 md:grid-cols-[1fr_auto] md:p-12">
          <div><h2 className="text-3xl md:text-4xl">Sell clothes? Hang them here</h2><p className="mt-3 max-w-xl text-lg">Put your collection in every shopper’s wardrobe, and add a Try on button to your own store.</p></div>
          <Link href="/brands" className="btn !min-h-14 !px-8 text-lg">See plans for brands</Link>
        </div></section>
      </main>
      <SiteFooter />
    </>
  );
}
