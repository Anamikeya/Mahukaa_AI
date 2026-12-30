import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { CreditPacks } from "@/components/Credits";
import { SiteHeader } from "@/components/Site";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { CREDITS } from "@/lib/plans";
import { leftFor, shopperLimit } from "@/lib/tryon";

export const metadata: Metadata = { title: "Get more try-ons", robots: { index: false } };
export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/login?next=/credits");
  const [{ free, credits }, rows] = await Promise.all([leftFor(u.id), db.select().from(payments).where(and(eq(payments.userId, u.id), eq(payments.kind, "credits"))).orderBy(desc(payments.id)).limit(20)]);
  return (
    <div className="min-h-dvh bg-cream"><SiteHeader /><main className="wrap grid max-w-3xl gap-6 py-8">
      <div><h1 className="text-3xl">Get more try-ons</h1><p className="text-muted">You get {shopperLimit()} free try-ons every day. Buy more only if you need them.</p></div>
      <div className="card grid grid-cols-2 gap-4 !rounded-[2rem] p-6"><p><span className="display block text-4xl text-brand">{free}</span>free, left today</p><p><span className="display block text-4xl text-brand">{credits}</span>bought</p></div>
      <CreditPacks packs={CREDITS.map((p) => ({ ...p }))} mock={process.env.PAYMENT_MODE !== "razorpay"} email={u.email} />
      <p className="text-muted">Prices include GST. Free try-ons are used first, bought ones do not expire, and a try-on that fails is given back. A whole outfit counts as one.</p>
      {rows.length > 0 && <section><h2 className="mb-2 text-2xl">Your purchases</h2><ul>{rows.map((r) => <li key={r.id} className="flex justify-between gap-4 border-t border-line py-2"><span>{r.note}<span className="block text-sm text-muted">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></span><span className="tabular-nums">₹{(r.amount / 100).toLocaleString("en-IN")}</span></li>)}</ul></section>}
      <Link href="/tryon" className="link">Back to your wardrobe</Link>
    </main></div>
  );
}
