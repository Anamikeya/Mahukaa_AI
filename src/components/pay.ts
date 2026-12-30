"use client";
export type Order = { mode: "mock" } | { mode: "razorpay"; key: string; orderId: string };
type Paid = { order: string; payment: string; signature: string };
type Checkout = new (o: object) => { open: () => void };
/** Opens Razorpay's payment window for a one-time order. True once our server has confirmed the payment, false if the person closed the window. The page must load Razorpay's script. */
export function payOrder(o: Order, about: { description: string; email: string }, confirm: (p: Paid) => Promise<unknown>): Promise<boolean> {
  if (o.mode === "mock") return Promise.resolve(true);
  const Razorpay = (window as unknown as { Razorpay?: Checkout }).Razorpay;
  if (!Razorpay) return Promise.reject(new Error("not loaded"));
  return new Promise((yes, no) => new Razorpay({
    key: o.key, order_id: o.orderId, name: "Mahukaa AI", description: about.description, prefill: { email: about.email }, theme: { color: "#660000" }, modal: { ondismiss: () => yes(false) },
    handler: (p: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => { confirm({ order: p.razorpay_order_id, payment: p.razorpay_payment_id, signature: p.razorpay_signature }).then(() => yes(true), no); },
  }).open());
}
