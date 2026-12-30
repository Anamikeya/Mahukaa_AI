import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/Site";
import { PAID, PLANS, FEES } from "@/lib/plans";

export const metadata: Metadata = { title: "For brands", description: "Put your clothes in every shopper's wardrobe and add AI try-on to your own store." };
const n = (x: number) => x.toLocaleString("en-IN");
export default function Page() {
  return (
    <><SiteHeader /><main>
      <section className="bg-cream pb-20 pt-14"><div className="wrap grid gap-5"><h1 className="max-w-3xl text-[clamp(2.2rem,5vw,4rem)]">Let shoppers wear your clothes before they buy</h1><p className="max-w-xl text-xl text-muted">One monthly plan covers both the public wardrobe and your own store.</p><Link href="/dashboard/start" className="cta cta-main justify-self-start !px-8 text-lg">Start a 14-day free trial</Link></div></section>
      <section className="wrap -mt-10 grid gap-5 md:grid-cols-2">
        <div className="rounded-3xl bg-blush p-7 md:p-9"><h2 className="text-3xl">In the Mahukaa wardrobe</h2><p className="mt-3">Your collection hangs beside other brands. Shoppers try it on, and Buy takes them straight to your product page.</p><ul className="mt-4 list-disc pl-5"><li>Add clothes one by one, from a CSV file or by API</li><li>AI fills in the name, type and tags from the photo</li><li>See what gets tried on and what gets clicked</li></ul></div>
        <div className="rounded-3xl bg-white p-7 shadow-[0_10px_50px_rgb(60_10_10/.12)] md:p-9"><h2 className="text-3xl">On your own store</h2><p className="mt-3">Paste one line of code, then add a Try on button to any product. Shoppers never leave your page.</p><ul className="mt-4 list-disc pl-5"><li>Works with Shopify, WooCommerce, Wix or custom sites</li><li>No account needed for your shoppers</li><li>API and SDK for apps and custom flows</li></ul></div>
      </section>
      <section className="wrap pt-16"><h2 className="text-3xl md:text-4xl">Plans</h2><p className="mt-2 text-muted">Shoppers try on free every day. Try-ons that fail are never counted. After your free trial, each Buy press that sends a shopper to you costs ₹{FEES.press} from a prepaid wallet; extra try-ons (₹{FEES.pack.price} for {FEES.pack.tryons}) and featured spots (₹{FEES.feature.price} for {FEES.feature.days} days) are optional. You can pay monthly with automatic renewal, or for one month at a time. Prices do not include GST, and AI edits to a look count as try-ons.</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">{PAID.map((id) => { const p = PLANS[id]; return <li key={id} className="rounded-2xl border border-line p-6"><h3 className="display text-2xl">{p.name}</h3><p className="my-2"><span className="display text-4xl">₹{n(p.price)}</span> a month</p><p>{n(p.tryons)} try-ons a month<br />Up to {n(p.clothes)} clothes</p></li>; })}</ul></section>
      <section className="wrap max-w-3xl pt-16"><h2 className="mb-4 text-3xl">Good to know</h2>{[["Can I see shoppers’ photos?", "No. Photos and looks belong to the shopper. You see totals only."], ["What photos work best?", "One clear, front-on photo that shows every piece of the outfit. The AI can only copy what it can see."], ["Does it show the real fit?", "It shows style, not fit. For fit, shoppers get a size suggestion based on your own size chart."], ["What if I run out of try-ons?", "Try-on pauses until your plan renews, or you can move up at any time."]].map(([q, a]) => <details key={q} className="border-t border-line py-4"><summary className="text-lg font-medium">{q}</summary><p className="mt-2 text-muted">{a}</p></details>)}</section>
    </main><SiteFooter /></>
  );
}
