import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brands, type Brand } from "@/db/schema";
import { HttpError } from "./http";
import { PAID, type PaidPlan } from "./plans";

export function paymentMode(): "razorpay" | "mock" {
  if (process.env.PAYMENT_MODE === "razorpay") return "razorpay";
  if (process.env.NODE_ENV === "production") throw new HttpError(503, "Payments are not set up yet.", "payments_off");
  return "mock";
}
const planIds = () => ({ starter: process.env.RAZORPAY_PLAN_STARTER, growth: process.env.RAZORPAY_PLAN_GROWTH, scale: process.env.RAZORPAY_PLAN_SCALE });

type Sub = { id: string; plan_id: string; status: string; current_start: number | null; current_end: number | null; notes?: { brand_id?: string } };
export async function razorpay<T>(path: string, init?: { method: string; body: object }): Promise<T> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: key } = process.env;
  if (!id || !key) throw new HttpError(503, "Payments are not set up yet.", "payments_off");
  const r = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init?.method ?? "GET", signal: AbortSignal.timeout(20_000), body: init && JSON.stringify(init.body),
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${key}`).toString("base64")}`, "Content-Type": "application/json" },
  });
  if (!r.ok) { console.error("razorpay", path, r.status, (await r.text()).slice(0, 300)); throw new HttpError(502, "The payment service did not respond. Please try again.", "payments_error"); }
  return r.json() as Promise<T>;
}

export async function subscribe(brand: Brand, plan: PaidPlan) {
  if (paymentMode() === "mock") {
    const now = new Date();
    await db.update(brands).set({ plan, billing: "active", periodStart: now, periodEnd: new Date(now.getTime() + 30 * 86_400_000), subscriptionId: `mock_${Date.now()}` }).where(eq(brands.id, brand.id));
    return { mode: "mock" as const };
  }
  const plan_id = planIds()[plan];
  if (!plan_id) throw new HttpError(503, "This plan is not set up yet.", "payments_off");
  const sub = await razorpay<Sub>("/subscriptions", { method: "POST", body: { plan_id, total_count: 120, customer_notify: 1, notes: { brand_id: String(brand.id) } } });
  return { mode: "razorpay" as const, key: process.env.RAZORPAY_KEY_ID!, subscriptionId: sub.id };
}

export function validHmac(message: string, signature: string, key: string | undefined) {
  if (!key) return false;
  const a = Buffer.from(createHmac("sha256", key).update(message).digest("hex")), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** What a Razorpay subscription means for a brand. Null when the event should be ignored. */
export function planChange(brand: Pick<Brand, "id" | "subscriptionId">, sub: Sub, ids: Record<PaidPlan, string | undefined>, now = new Date()) {
  if (sub.notes?.brand_id !== String(brand.id)) return null;
  const plan = PAID.find((p) => ids[p] === sub.plan_id), current = sub.id === brand.subscriptionId;
  const at = (s: number | null, d: Date) => (s ? new Date(s * 1000) : d);
  if (sub.status === "active" || sub.status === "authenticated") {
    if (!plan) return null;
    return { plan, billing: "active", subscriptionId: sub.id, periodStart: at(sub.current_start, now), periodEnd: at(sub.current_end, new Date(now.getTime() + 86_400_000)) };
  }
  if (!current) return null; // an older subscription ending after an upgrade
  if (sub.status === "pending" || sub.status === "halted") return { billing: "past_due" };
  if (sub.status === "cancelled" || sub.status === "completed" || sub.status === "expired") return { billing: "cancelled" };
  return null;
}
/** Asks Razorpay for the truth instead of trusting the browser or the event's contents. Safe to run repeatedly. */
export async function syncSubscription(id: string) {
  if (!/^sub_\w+$/.test(id)) return;
  const sub = await razorpay<Sub>(`/subscriptions/${id}`);
  const [brand] = await db.select().from(brands).where(eq(brands.id, Number(sub.notes?.brand_id ?? 0)));
  const set = brand && planChange(brand, sub, planIds());
  if (!set) return;
  await db.update(brands).set(set).where(eq(brands.id, brand.id));
  if (set.subscriptionId && brand.subscriptionId?.startsWith("sub_") && brand.subscriptionId !== set.subscriptionId) await cancelAt(brand.subscriptionId, false).catch((e) => console.error("could not cancel old subscription", brand.subscriptionId, e));
}
export const cancelAt = (id: string, atPeriodEnd: boolean) => razorpay(`/subscriptions/${id}/cancel`, { method: "POST", body: { cancel_at_cycle_end: atPeriodEnd ? 1 : 0 } });
export async function cancel(brand: Brand) {
  if (brand.billing !== "active" && brand.billing !== "past_due") throw new HttpError(400, "There is no active plan to cancel.");
  if (brand.subscriptionId?.startsWith("sub_")) await cancelAt(brand.subscriptionId, true);
  await db.update(brands).set({ billing: "cancelled" }).where(eq(brands.id, brand.id));
}
