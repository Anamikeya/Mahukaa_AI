import { syncSubscription, validHmac } from "@/lib/billing";
import { HttpError, ok, route } from "@/lib/http";

export const POST = route(async (req: Request) => {
  const raw = await req.text();
  if (!validHmac(raw, req.headers.get("x-razorpay-signature") ?? "", process.env.RAZORPAY_WEBHOOK_SECRET)) throw new HttpError(400, "Bad signature", "bad_signature");
  const id = JSON.parse(raw)?.payload?.subscription?.entity?.id;
  if (typeof id === "string") await syncSubscription(id); // an error here answers 5xx, so Razorpay sends it again
  return ok({ ok: true });
});
