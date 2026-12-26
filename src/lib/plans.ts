import type { Brand } from "@/db/schema";

/** Prices in rupees per month. Each try-on costs about ₹3 in Gemini fees, so limits keep every plan above cost. */
export const PLANS = {
  trial: { name: "Free trial", price: 0, tryons: 25, clothes: 20 },
  starter: { name: "Starter", price: 1999, tryons: 300, clothes: 100 },
  growth: { name: "Growth", price: 5999, tryons: 1200, clothes: 500 },
  scale: { name: "Scale", price: 14999, tryons: 3500, clothes: 3000 },
} as const;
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
