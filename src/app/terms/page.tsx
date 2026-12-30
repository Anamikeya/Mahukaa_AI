import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Site";

export const metadata: Metadata = { title: "Terms" };
export default function Page() {
  return (
    <><SiteHeader /><main className="wrap prose-page max-w-3xl py-12"><h1 className="mb-4 text-4xl">Terms</h1>
      <h2>For shoppers</h2><ul><li>You must be 18 or older and use only photos of yourself, fully clothed.</li><li>Looks are AI previews. Real fit, colour and fabric can differ. Size suggestions are a guide.</li><li>Clothes are sold by each brand on its own site. Orders, delivery and returns are between you and the brand.</li><li>You get free try-ons every day. You can buy more; prices include GST. Bought try-ons are used after the free ones, do not expire, and are given back if a try-on fails. They work only on Mahukaa AI and are lost if you delete your account.</li></ul>
      <h2>For brands</h2><ul><li>You must have the right to use every photo you add, including the right to show the people in it.</li><li>Get each shopper’s agreement before sending their photo to our API.</li><li>Plans renew monthly until cancelled, unless you pay for one month at a time, which lasts 30 days and does not renew. A cancelled plan works until the end of the paid period.</li><li>We review brands and may remove clothes or suspend a brand that breaks these terms.</li></ul>
      <h2>Contact</h2><p>info@mahukaa.com</p>
    </main><SiteFooter /></>
  );
}
