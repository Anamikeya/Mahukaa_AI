import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, garments, ledger, type Brand, type Garment } from "@/db/schema";
import { paymentMode, razorpay } from "./billing";
import { HttpError } from "./http";
import { FEES } from "./plans";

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
  const from = Math.max(Date.now(), g.featuredUntil?.getTime() ?? 0), until = new Date(from + FEES.feature.days * 86_400_000);
  await spend(brand, "feature", FEES.feature.price, `Featured: ${g.title.slice(0, 150)}`, (tx) => tx.update(garments).set({ featuredUntil: until }).where(and(eq(garments.id, g.id), eq(garments.brandId, brand.id))));
  return until;
}

/** Adds money once per payment, however many times we are told about it. */
async function credit(brandId: number, paise: number, ref: string) {
  await db.transaction(async (tx) => {
    try { await tx.insert(ledger).values({ brandId, kind: "money", amount: paise, note: "Money added", ref }); } catch (e) { if ((e as { cause?: { code?: string } }).cause?.code === "ER_DUP_ENTRY" || (e as { code?: string }).code === "ER_DUP_ENTRY") return; throw e; }
    await tx.update(brands).set({ wallet: sql`${brands.wallet} + ${paise}` }).where(eq(brands.id, brandId));
  });
}
type Order = { id: string; status: string; notes?: { brand_id?: string; wallet?: string } };
/** The shopper never pays; the seller adds money, plus GST, and fees come out of it. */
export async function addMoney(brand: Brand, rupees: number) {
  if (paymentMode() === "mock") { await credit(brand.id, rupees * 100, `mock_${brand.id}_${Date.now()}`); return { mode: "mock" as const }; }
  const order = await razorpay<Order>("/orders", { method: "POST", body: { amount: Math.round(rupees * 100 * (1 + FEES.gst)), currency: "INR", notes: { brand_id: String(brand.id), wallet: String(rupees * 100) } } });
  return { mode: "razorpay" as const, key: process.env.RAZORPAY_KEY_ID!, orderId: order.id };
}
/** Asks Razorpay whether the order was paid instead of trusting the browser. Safe to run repeatedly. */
export async function syncOrder(id: string) {
  if (!/^order_\w+$/.test(id)) return;
  const o = await razorpay<Order>(`/orders/${id}`), paise = Number(o.notes?.wallet), brandId = Number(o.notes?.brand_id);
  if (o.status === "paid" && Number.isInteger(paise) && paise > 0 && brandId > 0) await credit(brandId, paise, o.id);
}
