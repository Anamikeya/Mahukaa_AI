import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, garments, ledger, payments, users, type Brand, type Garment, type User } from "@/db/schema";
import { cancelAt, paymentMode, razorpay } from "./billing";
import { HttpError } from "./http";
import { CREDITS, FEES, monthPaise, nextMonth, PAID, PLANS, type PaidPlan } from "./plans";

const short = () => new HttpError(402, "There is not enough money in your wallet. Add money first.", "wallet_low");
/** Takes money for something the seller chose to buy. The wallet must cover it in full. */
async function spend(brand: Brand, kind: "tryons" | "feature", rupees: number, note: string, then: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<unknown>) {
  await db.transaction(async (tx) => {
    const [b] = await tx.select().from(brands).where(eq(brands.id, brand.id)).for("update");
    if (!b || b.wallet < rupees * 100) throw short();
    await tx.update(brands).set({ wallet: sql`${brands.wallet} - ${rupees * 100}` }).where(eq(brands.id, b.id));
    await tx.insert(ledger).values({ brandId: b.id, kind, amount: -rupees * 100, note });
    await then(tx);
  });
}
export const buyTryons = (brand: Brand) => spend(brand, "tryons", FEES.pack.price, `${FEES.pack.tryons} extra try-ons`, (tx) => tx.update(brands).set({ bonusTryons: sql`${brands.bonusTryons} + ${FEES.pack.tryons}` }).where(eq(brands.id, brand.id)));
export async function feature(brand: Brand, g: Garment) {
  if (g.status !== "active") throw new HttpError(400, "Show this piece first, then feature it.");
  if (brand.status !== "approved" || !brand.inWardrobe) throw new HttpError(400, "Shoppers cannot see your shop yet, so featuring would be wasted. Try again once your clothes show in the wardrobe.", "not_visible");
  const from = Math.max(Date.now(), g.featuredUntil?.getTime() ?? 0), until = new Date(from + FEES.feature.days * 86_400_000);
  await spend(brand, "feature", FEES.feature.price, `Featured: ${g.title.slice(0, 150)}`, (tx) => tx.update(garments).set({ featuredUntil: until }).where(and(eq(garments.id, g.id), eq(garments.brandId, brand.id))));
  return until;
}

const isRepeat = (e: unknown) => (e as { cause?: { code?: string } }).cause?.code === "ER_DUP_ENTRY" || (e as { code?: string }).code === "ER_DUP_ENTRY";
/** Adds money once per payment, however many times we are told about it. */
async function credit(brandId: number, paise: number, ref: string) {
  await db.transaction(async (tx) => {
    try { await tx.insert(ledger).values({ brandId, kind: "money", amount: paise, note: "Money added", ref }); } catch (e) { if (isRepeat(e)) return; throw e; }
    await tx.update(brands).set({ wallet: sql`${brands.wallet} + ${paise}` }).where(eq(brands.id, brandId));
  });
}
type Order = { id: string; status: string; amount: number; notes?: { brand_id?: string; wallet?: string; user_id?: string; credits?: string; month?: string } };
const order = async (paise: number, notes: Order["notes"]) => ({ mode: "razorpay" as const, key: process.env.RAZORPAY_KEY_ID!, orderId: (await razorpay<Order>("/orders", { method: "POST", body: { amount: paise, currency: "INR", notes } })).id });

/** Gives a shopper the try-ons they paid for, once per payment. */
async function giveCredits(userId: number, tryons: number, paise: number, ref: string) {
  await db.transaction(async (tx) => {
    try { await tx.insert(payments).values({ ref, kind: "credits", userId, amount: paise, note: `${tryons} try-ons` }); } catch (e) { if (isRepeat(e)) return; throw e; }
    await tx.update(users).set({ credits: sql`${users.credits} + ${tryons}` }).where(eq(users.id, userId));
  });
}
export async function buyCredits(user: User, pack: (typeof CREDITS)[number]) {
  if (paymentMode() === "mock") { await giveCredits(user.id, pack.tryons, pack.price * 100, `mock_u${user.id}_${Date.now()}`); return { mode: "mock" as const }; }
  return order(pack.price * 100, { user_id: String(user.id), credits: String(pack.tryons) });
}

/** Turns a plan on for a month, once per payment. */
async function giveMonth(brandId: number, plan: PaidPlan, paise: number, ref: string) {
  const old = await db.transaction(async (tx) => {
    const [b] = await tx.select().from(brands).where(eq(brands.id, brandId)).for("update");
    if (!b) return null;
    try { await tx.insert(payments).values({ ref, kind: "month", brandId, userId: b.ownerId, amount: paise, note: `${PLANS[plan].name}, one month` }); } catch (e) { if (isRepeat(e)) return null; throw e; }
    await tx.update(brands).set({ plan, billing: "month", subscriptionId: null, ...nextMonth(b, plan) }).where(eq(brands.id, b.id));
    return b.subscriptionId;
  });
  // A cancelled subscription may still have days to run. End it, so its messages cannot change the plan just paid for.
  if (old?.startsWith("sub_")) await cancelAt(old, false).catch((e) => console.error("could not end old subscription", old, e));
}
export async function buyMonth(brand: Brand, plan: PaidPlan) {
  if (brand.billing === "house") throw new HttpError(400, "Your plan is billed directly with Mahukaa.");
  if (brand.billing === "active" || brand.billing === "past_due") throw new HttpError(409, "Your plan renews by itself. Cancel it first if you would rather pay month by month.", "renews");
  if (brand.billing === "month" && brand.plan === plan && brand.periodEnd.getTime() > Date.now() + 30 * 86_400_000) throw new HttpError(409, "You have already paid for next month.", "paid_ahead");
  if (paymentMode() === "mock") { await giveMonth(brand.id, plan, monthPaise(plan), `mock_m${brand.id}_${Date.now()}`); return { mode: "mock" as const }; }
  return order(monthPaise(plan), { brand_id: String(brand.id), month: plan });
}

/** The seller adds money, plus GST, and fees come out of it. */
export async function addMoney(brand: Brand, rupees: number) {
  if (paymentMode() === "mock") { await credit(brand.id, rupees * 100, `mock_${brand.id}_${Date.now()}`); return { mode: "mock" as const }; }
  return order(Math.round(rupees * 100 * (1 + FEES.gst)), { brand_id: String(brand.id), wallet: String(rupees * 100) });
}
/** Asks Razorpay whether the order was paid instead of trusting the browser. Safe to run repeatedly. */
export async function syncOrder(id: string) {
  if (!/^order_\w+$/.test(id)) return;
  const o = await razorpay<Order>(`/orders/${id}`), whole = (s?: string) => { const n = Number(s); return Number.isInteger(n) && n > 0 ? n : 0; };
  if (o.status !== "paid") return;
  const paise = whole(o.notes?.wallet), brandId = whole(o.notes?.brand_id), userId = whole(o.notes?.user_id), tryons = whole(o.notes?.credits), plan = PAID.find((p) => p === o.notes?.month);
  if (brandId && paise) await credit(brandId, paise, o.id);
  else if (brandId && plan) await giveMonth(brandId, plan, o.amount, o.id);
  else if (userId && tryons) await giveCredits(userId, tryons, o.amount, o.id);
}
