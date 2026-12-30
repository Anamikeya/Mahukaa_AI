import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { validHmac } from "@/lib/billing";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";
import { CREDITS } from "@/lib/plans";
import { buyCredits, syncOrder } from "@/lib/wallet";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy"), tryons: z.number() }),
  z.object({ action: z.literal("verify"), order: z.string().max(60), payment: z.string().max(60), signature: z.string().max(200) }),
]);
/** Extra try-ons for a shopper. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser(), d = await body(req, Action);
  throttle(`credits:${u.id}`, 20, 600);
  if (d.action === "buy") {
    const pack = CREDITS.find((p) => p.tryons === d.tryons);
    if (!pack) throw new HttpError(400, "Choose one of the packs shown.");
    return ok(await buyCredits(u, pack));
  }
  if (!validHmac(`${d.order}|${d.payment}`, d.signature, process.env.RAZORPAY_KEY_SECRET)) throw new HttpError(400, "We could not confirm this payment. If you were charged, please contact us.", "bad_signature");
  await syncOrder(d.order);
  return ok({ ok: true });
});
