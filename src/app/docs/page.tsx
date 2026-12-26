import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/Site";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Developer guide" };
const C = ({ children }: { children: string }) => <code className="code my-4" tabIndex={0}>{children}</code>;
export default function Page() {
  const o = siteUrl();
  return (
    <><SiteHeader /><main className="wrap prose-page max-w-4xl py-12">
      <h1 className="mb-4 text-4xl md:text-5xl">Developer guide</h1>
      <p>Get your keys in the <Link className="link" href="/dashboard/install">dashboard</Link>. The public key (mk_pk_) is safe in web pages and only works on sites you list. The secret key (mk_sk_) belongs on your server.</p>
      <h2>Try on button</h2>
      <C>{`<script src="${o}/widget.js" data-key="mk_pk_..." defer></script>
<button data-mahukaa-tryon="YOUR-SKU">Try it on</button>

<script>
  // The shopper pressed "I want this"
  document.addEventListener("mahukaa:choose", (e) => addToCart(e.detail.sku));
</script>`}</C>
      <h2>Server SDK</h2>
      <C>{`import { Mahukaa } from "@mahukaa/tryon";
const mahukaa = new Mahukaa({ apiKey: process.env.MAHUKAA_SECRET_KEY, baseUrl: "${o}" });

// Add clothes. The same SKU again updates the item.
await mahukaa.garments.upsert({
  sku: "RED-01", title: "Red Anarkali", category: "full", price: 2499,
  image_url: "https://yourshop.com/red.jpg", product_url: "https://yourshop.com/red",
});

// Make a look and wait for it
const look = await mahukaa.tryons.run({ garment: "RED-01", personImage: photoBytes, consent: true });
console.log(look.image_url);`}</C>
      <h2>REST API</h2>
      <p>Send your secret key as a bearer token. Bodies and answers are JSON. Prices are in rupees.</p>
      <div className="overflow-x-auto"><table className="w-full min-w-xl text-left"><tbody>{[["GET /api/v1/garments", "List clothes. limit up to 100, and offset"], ["POST /api/v1/garments", "Add or update by sku, with image_url or image_base64"], ["GET, PATCH, DELETE /api/v1/garments/{id or sku}", "Read, change or remove one item"], ["POST /api/v1/tryons", "Start a look: garment, person_image_base64, consent: true"], ["GET /api/v1/tryons/{id}", "Check it every 2 seconds until status is completed or failed"], ["DELETE /api/v1/tryons/{id}", "Delete the image now"], ["GET /api/v1/usage", "Try-ons and clothes used in this period"]].map(([a, b]) => <tr key={a} className="border-t border-line align-top"><td className="py-2 pr-4"><code className="text-[.95rem]">{a}</code></td><td className="py-2">{b}</td></tr>)}</tbody></table></div>
      <C>{`curl ${o}/api/v1/usage -H "Authorization: Bearer mk_sk_..."`}</C>
      <h2>Consent and privacy</h2>
      <p>When you send a photo by API, consent: true confirms that the shopper is 18 or older and agreed to their photo being sent to Google Gemini to make the image. The photo you send is not stored. Finished looks are deleted after 7 days, and image links stop working after one to two hours, so save the image if you need it longer.</p>
      <h2>Errors</h2>
      <p>Failed calls answer with <code>{`{ "error": { "code", "message" } }`}</code>. A failed look does not count toward your plan.</p>
      <ul><li><code>unauthenticated</code>: the key is missing or wrong</li><li><code>plan_inactive</code> or <code>quota_used</code>: choose or upgrade a plan</li><li><code>rate_limited</code>: slow down and try again. The SDK does this for you</li><li><code>bad_image</code>: the photo could not be read, or is too small or too large</li></ul>
    </main><SiteFooter /></>
  );
}
