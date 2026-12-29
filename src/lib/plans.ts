import type { Brand } from "@/db/schema";

/**
 * What a brand costs us, in rupees, rounded up. One Gemini picture is $0.0336 plus about $0.006 for the photos sent and
 * the checks, at ₹97 to the dollar. A try-on that fails its quality check is drawn a second time (TRYON_RETRIES), which costs
 * another picture and is not counted here: watch the "tryon" log lines for how often that happens. Razorpay takes 2% plus 0.9% for subscriptions, plus 18% GST on that fee.
 */
export const COST = { picture: 4, fee: 0.0342 };
/** Prices in rupees per month, before GST. Limits are set so a brand that uses every try-on still leaves 50% profit (checked by a test). */
export const PLANS = {
  trial: { name: "Free trial", price: 0, tryons: 25, clothes: 20 },
  starter: { name: "Starter", price: 1999, tryons: 225, clothes: 100 },
  growth: { name: "Growth", price: 5999, tryons: 675, clothes: 500 },
  scale: { name: "Scale", price: 14999, tryons: 1700, clothes: 3000 },
} as const;
export const profit = (p: { price: number; tryons: number }) => 1 - COST.fee - (p.tryons * COST.picture) / p.price;
/**
 * What sellers pay on top of their plan, in rupees before GST, from a prepaid wallet. Shoppers never pay.
 * press: each time a shopper presses Buy or Order on their piece (once per shopper per piece per day; free during the trial).
 * allowance: how far the wallet may go below zero before Buy is switched off for that seller.
 */
export const FEES = { press: 5, allowance: 200, add: [500, 1000, 2500], gst: 0.18, pack: { tryons: 50, price: 499 }, feature: { days: 7, price: 199 } } as const;
/** Whether shoppers can still be sent to this seller. */
export const canSell = (b: Pick<Brand, "wallet" | "billing">) => b.billing === "trial" || b.billing === "house" || b.wallet > -FEES.allowance * 100;
export type PlanId = keyof typeof PLANS;
export const PAID = ["starter", "growth", "scale"] as const;
export type PaidPlan = (typeof PAID)[number];
export const TRIAL_DAYS = 14;
const DAY = 86_400_000;
/** A failed renewal keeps working for a few days while Razorpay retries the card. */
const GRACE = 3 * DAY;

type Billing = Pick<Brand, "status" | "billing" | "plan" | "periodStart" | "periodEnd">;

export const planOf = (b: Pick<Brand, "plan">) => PLANS[b.plan as PlanId] ?? PLANS.trial;

/** Whether the brand may use try-on now. */
export function isLive(b: Billing, now = new Date()) {
  if (b.status === "suspended") return false;
  if (b.billing === "house") return true;
  const grace = b.billing === "active" || b.billing === "past_due" ? GRACE : 0;
  return now.getTime() < b.periodEnd.getTime() + grace;
}
/** Start of the window the monthly try-on limit is counted in. */
export function quotaStart(b: Billing, now = new Date()) {
  return b.billing === "house" ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) : b.periodStart;
}
