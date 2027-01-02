import type { Metadata } from "next";
import Link from "next/link";
import { BrandPreview } from "@/components/BrandPreview";
import { SiteFooter, SiteHeader } from "@/components/Site";
import { mixBrands, shopsOf, SPOTLIGHT_DAYS } from "@/lib/closet";
import { joinedBrands } from "@/lib/founding";
import { FEES, FOUNDING, PAID, PLANS, TRIAL_DAYS, welcome } from "@/lib/plans";
import { publicClothes } from "@/lib/tryon";

export const metadata: Metadata = { title: "For brands", description: "Open a shop where people try your clothes on their own photo. New brands start at the top.", alternates: { canonical: "/brands" } };
export const dynamic = "force-dynamic";
const n = (x: number) => x.toLocaleString("en-IN");
const Start = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <Link href="/dashboard/start" className={`cta cta-main !px-8 text-lg ${className}`}>{children}</Link>;

export default async function Page() {
  const [joined, rows] = await Promise.all([joinedBrands(), publicClothes()]), offer = welcome(joined), shops = shopsOf(mixBrands(rows)), live = shops.find((s) => !s.isNew) ?? shops[0];
  const samples = live?.images ?? [], founding = offer.left > 0, cta = `Start free for ${offer.days} days`;
  return (
    <><SiteHeader /><main>
      <section className="bg-cream pb-16 pt-10 md:pb-20 md:pt-14"><div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="grid justify-items-start gap-5">
          <h1 className="text-[clamp(2.3rem,5vw,3.75rem)]">Your brand, at the top of the shop</h1>
          <p className="max-w-xl text-lg text-muted md:text-xl">Shoppers try your clothes on their own photo, then buy from you on your website or WhatsApp. New brands are shown first for {SPOTLIGHT_DAYS} days.</p>
          <div className="flex flex-wrap items-center gap-3"><Start>{cta}</Start><Link href="/dashboard" prefetch={false} className="btn btn-quiet !min-h-14 !px-7 text-lg">Brand login</Link></div>
          <p className="text-muted">{offer.tryons} try-ons and up to {PLANS.trial.clothes} pieces included. No card needed.</p>
        </div>
        <BrandPreview samples={samples} />
      </div></section>

      {founding && <section className="wrap -mt-6"><div className="flex flex-wrap items-center justify-between gap-6 rounded-[2rem] bg-brand p-7 text-white md:p-10">
        <div className="max-w-2xl"><h2 className="text-3xl md:text-4xl">Be a founding brand</h2><p className="mt-2 text-lg text-white/90">The first {FOUNDING.places} brands get {FOUNDING.days} days free and {offer.tryons} try-ons, in place of the usual {TRIAL_DAYS} days and {PLANS.trial.tryons}. It is added when you sign up.</p></div>
        <p className="text-center"><span className="display block text-6xl font-semibold lining-nums text-brass">{offer.left}</span>{offer.left === 1 ? "place" : "places"} left</p>
      </div></section>}

      <section className="wrap pt-20"><h2 className="max-w-2xl text-3xl md:text-4xl">Small brands do not get buried here</h2>
        <div className="mt-8 grid gap-x-10 gap-y-9 md:grid-cols-2">{[
          [`${SPOTLIGHT_DAYS} days in the spotlight`, "New brands share the big pictures at the top of the Shop, and their clothes come first in our lists, right after pieces marked Featured. It is free and starts the day you join."],
          ["Every brand takes turns", "After any Featured pieces, lists show one piece from each brand before a second from any. The order changes every day, so a shop with 20 pieces is seen beside one with 2,000."],
          ["A shop page of your own", "Your name, your story and all your pieces on one link. Put it in your Instagram bio or WhatsApp status."],
          ["Easy to find", "Shoppers can search your name, pick you in the brand filter, or find you in the Brands section."],
        ].map(([t, d]) => <div key={t} className="border-t-2 border-brand pt-4"><h3 className="display text-2xl font-semibold">{t}</h3><p className="mt-2 text-muted">{d}</p></div>)}</div>
        {live && <p className="mt-9"><Link href={`/tryon?view=brand&brand=${live.slug}`} className="link text-lg">See a brand page: {live.name}</Link></p>}
      </section>

      <section className="mt-20 bg-cream py-16"><div className="wrap"><h2 className="text-3xl md:text-4xl">Open your shop in three steps</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">{[
          ["Sign up", "Your brand name, and a website or a WhatsApp number for orders. That is all."],
          ["Add your photos", "One clear, front-on photo per piece. AI fills in the name, type and tags. Have many? Upload a CSV file."],
          ["We check, you go live", "We look over each new brand. Once approved, your clothes appear in the Shop."],
        ].map(([t, d], i) => <li key={t} className="card !rounded-[2rem] p-6"><span className="display text-4xl font-semibold text-brass" aria-hidden>{i + 1}</span><h3 className="display mt-2 text-xl font-semibold">{t}</h3><p className="mt-1 text-muted">{d}</p></li>)}</ol></div></section>

      <section className="wrap grid gap-5 pt-20 md:grid-cols-2">
        <div className="rounded-[2rem] bg-blush p-7 md:p-9"><h2 className="text-3xl">Try on in your own store too</h2><p className="mt-3">Paste one line of code and add a Try on button to any product. Shoppers stay on your page and need no account. It works with Shopify, WooCommerce, Wix and custom sites.</p><Link href="/docs" className="link mt-4 inline-block">Read the setup guide</Link></div>
        <div className="rounded-[2rem] border border-line p-7 md:p-9"><h2 className="text-3xl">See what shoppers want</h2><p className="mt-3">Your dashboard counts try-ons, saves, shares and Buy presses for each piece, so you know what to restock and what to promote. Shoppers’ photos stay private: you see totals only.</p></div>
      </section>

      <section className="wrap pt-20"><h2 className="text-3xl md:text-4xl">After the free days</h2><p className="mt-2 max-w-2xl text-muted">Pay monthly with automatic renewal, or one month at a time. Prices do not include GST.</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">{PAID.map((id) => { const p = PLANS[id]; return <li key={id} className="rounded-[2rem] border border-line p-7"><h3 className="display text-2xl font-semibold">{p.name}</h3><p className="my-3"><span className="display text-4xl font-semibold">₹{n(p.price)}</span> a month</p><p>{n(p.tryons)} try-ons a month<br />Up to {n(p.clothes)} pieces</p></li>; })}</ul>
        <div className="mt-6 rounded-[2rem] bg-cream p-7"><h3 className="display text-xl font-semibold">Paid from your wallet, only when used</h3><dl className="mt-3 grid gap-4 md:grid-cols-3">{[[`₹${FEES.press} each`, "Buy presses that send a shopper to you. Free during your trial."], [`₹${FEES.pack.price}`, `${FEES.pack.tryons} extra try-ons, if you run out. Optional.`], [`₹${FEES.feature.price}`, `One piece marked Featured for ${FEES.feature.days} days. Optional.`]].map(([t, d]) => <div key={d}><dt className="text-lg font-semibold">{t}</dt><dd className="text-muted">{d}</dd></div>)}</dl></div>
      </section>

      <section className="wrap max-w-3xl pt-20"><h2 className="mb-4 text-3xl">Good to know</h2>{[
        ["Do I need a website?", "No. Shoppers can order from you on WhatsApp, with the piece and price already written in the message."],
        ["Who takes the payment and delivers?", "You do, as you do today. We send the shopper to you and take no commission on the sale."],
        ["What photos work best?", "One clear, front-on photo that shows every piece of the outfit. The AI can only copy what it can see."],
        ["Does it show the real fit?", "It shows style, not fit. For fit, shoppers get a size suggestion based on your own size chart."],
        ["What happens after the spotlight?", "Your clothes stay in the Shop while your plan is active, and take turns with every other brand. You can feature a piece whenever you want extra attention."],
        ["What if I run out of try-ons?", "Extra try-ons in your wallet are used first. After that, try-on pauses until your plan renews, or you can move up at any time. Try-ons that fail are never counted. AI edits to a look count as try-ons."],
        ["What happens when the trial ends?", "Nothing is charged by itself. Your clothes leave the Shop until you choose a plan, and come back when you do."],
      ].map(([q, a]) => <details key={q} className="border-t border-line py-4"><summary className="text-lg font-medium">{q}</summary><p className="mt-2 text-muted">{a}</p></details>)}</section>

      <section className="wrap mt-16"><div className="grid justify-items-center gap-4 rounded-[2rem] bg-blush p-8 text-center md:p-12"><h2 className="text-3xl md:text-4xl">Put your first pieces in the Shop today</h2><Start>{cta}</Start></div></section>
    </main><SiteFooter /></>
  );
}
