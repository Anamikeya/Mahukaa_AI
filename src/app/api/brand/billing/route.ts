import { z } from "zod";
import { requireBrand } from "@/lib/auth";
import { cancel, subscribe, syncSubscription, validHmac } from "@/lib/billing";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";
import { PAID } from "@/lib/plans";
import { buyMonth, syncOrder } from "@/lib/wallet";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("subscribe"), plan: z.enum(PAID) }),
  z.object({ action: z.literal("month"), plan: z.enum(PAID) }),
  z.object({ action: z.literal("paid"), order: z.string().max(60), payment: z.string().max(60), signature: z.string().max(200) }),
  z.object({ action: z.literal("verify"), payment: z.string().max(60), subscription: z.string().max(60), signature: z.string().max(200) }),
  z.object({ action: z.literal("cancel") }),
]);
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), d = await body(req, Action);
  throttle(`billing:${b.id}`, 10, 600);
  if (d.action === "subscribe") return ok(await subscribe(b, d.plan));
  if (d.action === "month") return ok(await buyMonth(b, d.plan));
  if (d.action === "cancel") { await cancel(b); return ok({ ok: true }); }
  const signed = d.action === "paid" ? `${d.order}|${d.payment}` : `${d.payment}|${d.subscription}`;
  if (!validHmac(signed, d.signature, process.env.RAZORPAY_KEY_SECRET)) throw new HttpError(400, "We could not confirm this payment. If you were charged, please contact us.", "bad_signature");
  await (d.action === "paid" ? syncOrder(d.order) : syncSubscription(d.subscription));
  return ok({ ok: true });
});
