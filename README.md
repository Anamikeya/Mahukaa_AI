# Mahukaa AI

Virtual try-on for shoppers and brands.

- **Shoppers** (`/tryon`): save photos once, browse the wardrobe or open the 3D mirror, and see any outfit on themselves. A camera coach (MediaPipe pose detection, on the device) helps them take a good photo, and a layer editor lets them change the background, pose, hair or details of a look with AI. Looks can be saved, compared, shared and built up piece by piece. A stylist answers requests such as "a winter wedding, under ₹3,000", and sizes are suggested from the shopper's measurements and each brand's chart.
- **Brands** (`/dashboard`): one monthly plan covers both a place in the public wardrobe and Try on on their own site. They add clothes by form, CSV or API.
- **Developers** (`/docs`, [`sdk/`](sdk/README.md)): a REST API, a server SDK and a paste-in button. The Mahukaa store is loaded through the same SDK (`scripts/seed.ts`).

**Stack:** Next.js 16, MySQL/MariaDB with Drizzle, Tailwind 4, three.js, Google Gemini, Razorpay Subscriptions. It runs as one Node process, so it fits a Node.js web app plus MySQL host.

## Run locally

Needs Node 22+ and Docker.

```
npm install
cp .env.example .env      # then fill in AUTH_SECRET
npm run db:up             # its own database on port 3308
npm run db:migrate        # create or update tables
npm run build:sdk         # SDK and public/widget.js
npm run dev               # http://localhost:3200
npm run seed -- ../Mahukaa          # with the app running: loads Mahukaa's clothes
npm run admin -- you@example.com    # makes your account an admin, for /admin
```

Out of the box, try-ons are labelled placeholders and plans turn on without payment, so nothing costs money. Password reset emails are printed in the server log.

| Command | |
| --- | --- |
| `npm test` | Unit tests, and end-to-end tests. Start `npm run test:server` first: it runs on port 3201 with placeholder images, so tests never use the paid AI |
| `npm run typecheck`, `npm run lint` | Checks |
| `npm run db:generate` | After changing `src/db/schema.ts`: writes the next migration in `drizzle/` |
| `npm run build` | SDK, widget and production build |

## Design decisions

- **No custom body or pose algorithm.** Gemini keeps both when it edits the shopper's own photo. The only algorithm of ours is size suggestion (`src/lib/size.ts`), because the image shows style, not fit.
- **Limits** are checked inside a database lock in `src/lib/tryon.ts`: per brand and month, per shopper and day, and `TRYON_DAILY_BUDGET` for the whole platform. At a limit try-on pauses; there are no overage charges. Failed looks are not counted.
- **Privacy.** Shopper photos and looks are private files behind links that expire, and brands never see them. Pop-up and API photos are never written to disk, and those looks are deleted after 7 days. Gemini is called with `store: false`.
- **Rate limits are in memory**, so run one process. Running several needs a shared store.

## One-server hosting

`Dockerfile` and `deploy/` run the app, MariaDB and Caddy (automatic HTTPS) on one Linux server with Docker, 2 GB of memory plus swap, and ports 80 and 443 open.

1. On the server, create `~/mahukaa/deploy/live.env` with the values from `.env.example` (without `DATABASE_URL` and `STORAGE_DIR`), plus `DB_PASSWORD`. `SITE_URL` is the public `https://` address. Set `PAYMENT_MODE=off` until Razorpay is ready.
2. Run `deploy/deploy.sh user@server key.pem`. Run it again for every release; migrations run by themselves.

## Hostinger web app hosting

`bash deploy/hostinger.sh https://your-address out.zip` builds the site in Docker and makes a package to upload under Deployments (Next.js, Node 24, `npm run build`, output `.next`). Set the values from `.env.example` on its Environment variables page, with `STORAGE_DIR` outside the website folder. Hostinger drops everything after `?` on addresses that end in `.jpg`, so private photo links keep their key in the path.

## Going live

1. Set every value in `.env.example` on the host. `NODE_ENV=production` refuses the mock AI and mock payments. `SITE_URL` must also be set while building. Run `npm run db:migrate` on every release.
2. Point `STORAGE_DIR` at a folder that deploys do not overwrite, and back it up with the database.
3. In Razorpay, create three monthly plans at the prices in `src/lib/plans.ts` and set their ids. Add a webhook to `/api/razorpay/webhook` for the `subscription.*` events.
4. The proxy in front must set `X-Forwarded-For` itself; rate limits rely on it.
5. Have the privacy and terms pages reviewed. They describe how the code behaves, not legal advice.
6. The SDK's default address is `https://ai.mahukaa.com`. Change it in `sdk/src` if you use another, then run `npm publish -w @mahukaa/tryon`.

## Stylist, posts and share links

- **Stylist chat** (`/tryon?view=stylist`) and the **post writer** use Claude through `@anthropic-ai/sdk` (`src/lib/claude.ts`). Set `ANTHROPIC_API_KEY` in `.env`; `ANTHROPIC_MODEL` defaults to `claude-haiku-5-5` (a few paise a message; set `claude-opus-5-6` for the strongest replies). Without a key the stylist falls back to Gemini, then to plain word search, and posts use a simple template.
- **Share links**: a look is private until its owner chooses "Make a link". `/s/<id>` then shows the picture and a Buy button for each piece, and stops working when they choose "Stop sharing". Buy presses from shared looks are counted separately on the brand dashboard.
- **Seller shops**: every approved brand gets `/shop/<slug>`. Sellers without a website give a WhatsApp number instead; Buy then opens a WhatsApp chat with the order written out (`/go/<id>`), and is counted like any other Buy press.
- **Try-on pipeline** (`src/lib/ai.ts`, `dress`): the product is described once from its photo and the description is kept with it (`garments.brief`); the image model gets labelled photos and one structured prompt (`tryonPrompt`); a cheaper model then checks the result against the photo and the product (`inspect`, `judge`) and, when it finds a serious fault, the picture is drawn once more with the checker's notes. Busy or empty answers are retried once. `TRYON_RETRIES=0` turns the paid second drawing off. Each run logs one `tryon {ms, tries, first, second}` line.
- **Seller fees** (`FEES` in `src/lib/plans.ts`, `src/lib/wallet.ts`): Sellers keep a prepaid wallet (`/dashboard/wallet`, Razorpay orders, GST added at payment). Each Buy press costs ₹5 after the trial (`/go/<id>`; repeat presses and anything past ten pieces a day per shopper are free), extra try-ons are ₹499 for 50, and featuring a piece for 7 days is ₹199. Buy switches off for a seller whose wallet is more than ₹200 below zero. The Razorpay webhook must also send `order.paid`.
- **One month at a time** (`buyMonth` in `src/lib/wallet.ts`): sellers can pay for 30 days with an ordinary one-time payment instead of a renewing subscription, which needs cards or UPI Autopay switched on at Razorpay. The dashboard reminds them 5 days before it ends.
- **Shopper try-ons** (`CREDITS` in `src/lib/plans.ts`, `/credits`): after the free daily ones, shoppers can buy 10, 25 or 50 for ₹59, ₹149 or ₹299 with GST, priced for 17% profit. They do not count toward the brand's plan and are given back when a try-on fails.
- **Cancelling** (`cancelTryon` in `src/lib/tryon.ts`): Google charges for a picture once it is asked for, even if we hang up. So a try-on waits 5 seconds (`TRYON_CANCEL_MS`; 0 turns this off) before drawing, and Cancel works only until then. Nobody pays for a cancelled try-on. API try-ons start at once.
- **Favourites, price filter and sorting** in the wardrobe; **Promote** on the brand's Clothes page gives a try-on link and an AI-written post.
