import { syncSubscription, validHmac } from "@/lib/billing";
import { HttpError, ok, route } from "@/lib/http";
import { syncOrder } from "@/lib/wallet";

export const POST = route(async (req: Request) => {
  const raw = await req.text();
  if (!validHmac(raw, req.headers.get("x-razorpay-signature") ?? "", process.env.RAZORPAY_WEBHOOK_SECRET)) throw new HttpError(400, "Bad signature", "bad_signature");
  const message = JSON.parse(raw), payload = message?.payload;
  console.log("razorpay event", String(message?.event).slice(0, 60)); // so it is easy to see that messages arrive
  const id = payload?.subscription?.entity?.id, order = payload?.order?.entity?.id ?? payload?.payment?.entity?.order_id;
  if (typeof order === "string" && typeof id !== "string") await syncOrder(order); // wallet money, one month of a plan, or a shopper's try-ons
  if (typeof id === "string") await syncSubscription(id); // an error here answers 5xx, so Razorpay sends it again
  return ok({ ok: true });
});
