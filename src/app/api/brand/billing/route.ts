import { z } from "zod";
import { requireBrand } from "@/lib/auth";
import { cancel, subscribe, syncSubscription, validHmac } from "@/lib/billing";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";
import { PAID } from "@/lib/plans";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("subscribe"), plan: z.enum(PAID) }),
  z.object({ action: z.literal("verify"), payment: z.string().max(60), subscription: z.string().max(60), signature: z.string().max(200) }),
  z.object({ action: z.literal("cancel") }),
]);
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), d = await body(req, Action);
  throttle(`billing:${b.id}`, 10, 600);
  if (d.action === "subscribe") return ok(await subscribe(b, d.plan));
  if (d.action === "cancel") { await cancel(b); return ok({ ok: true }); }
  if (!validHmac(`${d.payment}|${d.subscription}`, d.signature, process.env.RAZORPAY_KEY_SECRET)) throw new HttpError(400, "We could not confirm this payment. If you were charged, please contact us.", "bad_signature");
  await syncSubscription(d.subscription);
  return ok({ ok: true });
});
