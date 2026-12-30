import { and, desc, eq, gte, sql } from "drizzle-orm";
import { WalletActions } from "@/components/dash/Wallet";
import { db } from "@/db";
import { clicks, ledger } from "@/db/schema";
import { pageBrand } from "@/lib/auth";
import { canSell, FEES } from "@/lib/plans";

export default async function Page() {
  const { user, brand } = await pageBrand(), since = new Date(new Date().getTime() - 30 * 86_400_000);
  const [[press], rows] = await Promise.all([
    db.select({ n: sql<number>`count(*)`, paid: sql<number>`coalesce(sum(${clicks.fee} > 0), 0)`, fees: sql<number>`coalesce(sum(${clicks.fee}), 0)` }).from(clicks).where(and(eq(clicks.brandId, brand.id), gte(clicks.createdAt, since))),
    db.select().from(ledger).where(eq(ledger.brandId, brand.id)).orderBy(desc(ledger.id)).limit(20),
  ]);
  const rupees = (paise: number) => `${paise < 0 ? "−" : ""}₹${(Math.abs(paise) / 100).toLocaleString("en-IN")}`, free = brand.billing === "trial" || brand.billing === "house";
  return (
    <div className="grid gap-5">
      <div><h1 className="text-3xl">Wallet</h1><p className="text-muted">Shoppers never pay to visit your shop. You pay a small fee when one of them is sent to you to buy.</p></div>
      {!canSell(brand) && <p role="alert" className="rounded-xl bg-[#fdeceb] p-4 text-[#8c1410]">Your Buy buttons are switched off because the wallet is more than ₹{FEES.allowance} below zero. Add money to switch them back on.</p>}
      <section className="grid gap-6 rounded-2xl bg-white p-6 md:grid-cols-3">
        <div><h2 className="font-sans text-base text-muted">Balance</h2><p className={`display text-4xl ${brand.wallet < 0 ? "text-[#8c1410]" : ""}`}>{rupees(brand.wallet)}</p><p className="text-[.95rem] text-muted">{brand.wallet < 0 ? `Buy stays on down to −₹${FEES.allowance}` : "Money you have added, less fees"}</p></div>
        <div><h2 className="font-sans text-base text-muted">Buy presses, last 30 days</h2><p className="display text-4xl">{Number(press.n).toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">{free ? "Free during your trial" : `${Number(press.paid).toLocaleString("en-IN")} charged, ${rupees(Number(press.fees))} in fees`}</p></div>
        <div><h2 className="font-sans text-base text-muted">Extra try-ons</h2><p className="display text-4xl">{brand.bonusTryons.toLocaleString("en-IN")}</p><p className="text-[.95rem] text-muted">Used after your plan’s try-ons run out</p></div>
      </section>
      <WalletActions amounts={[...FEES.add]} gst={FEES.gst} pack={FEES.pack} balance={brand.wallet / 100} mock={process.env.PAYMENT_MODE !== "razorpay"} email={user.email} />
      <section className="rounded-2xl bg-white p-6">
        <h2 className="text-2xl">What you pay</h2>
        <ul className="mt-2 grid gap-2">
          <li><strong>₹{FEES.press} for each Buy press.</strong> Charged when a shopper presses Buy or Order on your piece and is sent to your site or WhatsApp. The same shopper pressing the same piece again within a day is free, and one shopper is never charged for more than ten of your pieces a day. {free && "Nothing is charged during your free trial."}</li>
          <li><strong>₹{FEES.pack.price} for {FEES.pack.tryons} extra try-ons.</strong> Optional. They are used only after your plan’s try-ons run out, and they do not expire.</li>
          <li><strong>₹{FEES.feature.price} to feature a piece for {FEES.feature.days} days.</strong> Optional. It is shown first in the wardrobe, marked Featured. Choose Feature on the Clothes page.</li>
        </ul>
        <p className="mt-3 text-[.95rem] text-muted">Fees are before GST, which is added when you put money in. If the wallet runs out, Buy keeps working until it is ₹{FEES.allowance} below zero, then pauses until you add money.</p>
      </section>
      {rows.length > 0 && <section className="rounded-2xl bg-white p-6"><h2 className="mb-2 text-2xl">Recent activity</h2><table className="w-full text-left"><tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line"><td className="py-2 text-muted">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td><td>{r.note}</td><td className="text-right tabular-nums">{r.amount > 0 && "+"}{rupees(r.amount)}</td></tr>)}</tbody></table><p className="mt-2 text-[.95rem] text-muted">Buy-press fees are totalled above, not listed one by one.</p></section>}
    </div>
  );
}
