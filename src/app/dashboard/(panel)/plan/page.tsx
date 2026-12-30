import Link from "next/link";
import { PlanPicker } from "@/components/dash/Plan";
import { pageBrand } from "@/lib/auth";
import { FEES, PAID, planOf, PLANS } from "@/lib/plans";
import { usedBy } from "@/lib/tryon";

export default async function Page() {
  const { user, brand } = await pageBrand(), used = await usedBy(brand), p = planOf(brand);
  const end = brand.periodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }), paying = brand.billing === "active" || brand.billing === "past_due";
  const line = { trial: `Free trial until ${end}.`, active: `Renews on ${end}.`, past_due: "Your last payment did not go through. Please check your card with Razorpay.", cancelled: `Cancelled. Works until ${end}.`, month: `Paid until ${end}. It does not renew by itself.`, house: "Billed directly with Mahukaa." }[brand.billing];
  return (
    <div className="grid gap-5">
      <div><h1 className="text-3xl">Plan</h1><p className="text-muted">{p.name}. {line} {used.toLocaleString("en-IN")} of {p.tryons.toLocaleString("en-IN")} try-ons used.</p></div>
      {brand.billing !== "house" && <PlanPicker plans={PAID.map((id) => ({ id, ...PLANS[id] }))} current={paying ? brand.plan : null} canCancel={paying} month={brand.billing === "month" ? brand.plan : null} mock={process.env.PAYMENT_MODE !== "razorpay"} email={user.email} />}
      <p className="text-muted">When a month’s try-ons run out, try-on uses any extra try-ons you bought in your <Link href="/dashboard/wallet" className="link">wallet</Link>, then pauses until the plan renews or you move up. Each Buy press costs ₹{FEES.press} from the wallet once your trial ends. Try-ons that fail are not counted.</p>
    </div>
  );
}
