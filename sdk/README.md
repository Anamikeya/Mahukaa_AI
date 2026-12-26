# @mahukaa/tryon

Virtual try-on for any store. Get your keys in the Mahukaa AI dashboard, under **Install**.

## Button on your site (no code)

```html
<script src="https://ai.mahukaa.com/widget.js" data-key="mk_pk_..." defer></script>
<button data-mahukaa-tryon="YOUR-SKU">Try it on</button>
```

Add your domain under **Install** first, or the pop-up will stay blank. To add the product to the cart when a shopper picks it:

```js
document.addEventListener("mahukaa:choose", (e) => addToCart(e.detail.sku));
```

## React or any bundler

```ts
import { createTryOn } from "@mahukaa/tryon/widget";
const tryOn = createTryOn({ key: "mk_pk_...", onChoose: (sku) => addToCart(sku) });
tryOn.open("YOUR-SKU");
```

## Server (Node 18+)

```ts
import { Mahukaa } from "@mahukaa/tryon";
const mahukaa = new Mahukaa({ apiKey: process.env.MAHUKAA_SECRET_KEY! });

await mahukaa.garments.upsert({ sku: "RED-01", title: "Red Anarkali", category: "full", price: 2499, image_url: "https://...", product_url: "https://..." });
const look = await mahukaa.tryons.run({ garment: "RED-01", personImage: await readFile("me.jpg"), consent: true });
console.log(look.image_url);
```

`consent: true` confirms the shopper is 18 or older and agreed to their photo being processed. Failed calls throw `MahukaaError` with a `code`, such as `quota_used` or `photo_rejected`. API looks are deleted after 7 days.
