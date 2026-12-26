import { z } from "zod";
import { requireBrand } from "@/lib/auth";
import { validHmac } from "@/lib/billing";
import { findGarment } from "@/lib/garments";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";
import { FEES } from "@/lib/plans";
import { addMoney, buyTryons, feature, syncOrder } from "@/lib/wallet";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), amount: z.number().refine((n) => (FEES.add as readonly number[]).includes(n), "Choose one of the amounts shown.") }),
  z.object({ action: z.literal("verify"), order: z.string().max(60), payment: z.string().max(60), signature: z.string().max(200) }),
  z.object({ action: z.literal("tryons") }),
  z.object({ action: z.literal("feature"), garment: z.string().max(32) }),
]);
/** The seller's wallet: add money, buy extra try-ons, feature a piece. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), d = await body(req, Action);
  throttle(`wallet:${b.id}`, 20, 600);
  if (d.action === "add") return ok(await addMoney(b, d.amount));
  if (d.action === "tryons") { await buyTryons(b); return ok({ ok: true }); }
  if (d.action === "feature") {
    const g = await findGarment(b.id, d.garment);
    if (!g) throw new HttpError(404, "Not found", "not_found");
    return ok({ until: (await feature(b, g)).toISOString() });
  }
  if (!validHmac(`${d.order}|${d.payment}`, d.signature, process.env.RAZORPAY_KEY_SECRET)) throw new HttpError(400, "We could not confirm this payment. If you were charged, please contact us.", "bad_signature");
  await syncOrder(d.order);
  return ok({ ok: true });
});
