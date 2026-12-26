# Mahukaa AI

Virtual try-on for shoppers and brands.

- **Shoppers** (`/tryon`): save photos once, open a 3D wardrobe, drag clothes onto the mirror and see them on. Looks can be saved, compared, shared and built up piece by piece. A stylist answers requests such as "a winter wedding, under ₹3,000", and sizes are suggested from the shopper's measurements and each brand's chart.
- **Brands** (`/dashboard`): one monthly plan covers both a place in the public wardrobe and Try on on their own site. They add clothes by form, CSV or API.
- **Developers** (`/docs`, [`sdk/`](sdk/README.md)): a REST API, a server SDK and a paste-in button. The Mahukaa store is loaded through the same SDK (`scripts/seed.ts`).

**Stack:** Next.js 16, MySQL/MariaDB with Drizzle, Tailwind 4, three.js, Google Gemini, Razorpay Subscriptions. It runs as one Node process, so it fits a Node.js web app plus MySQL host.

## Run locally

Needs Node 22+ and Docker.

```
npm install
cp .env.example .env      # then fill in AUTH_SECRET
npm run db:up             # its own database on port 3308
npm run db:push           # create tables
npm run build:sdk         # SDK and public/widget.js
npm run dev               # http://localhost:3200
npm run seed -- ../Mahukaa          # with the app running: loads Mahukaa's clothes
npm run admin -- you@example.com    # makes your account an admin, for /admin
```

Out of the box, try-ons are labelled placeholders and plans turn on without payment, so nothing costs money. Password reset emails are printed in the server log.

| Command | |
| --- | --- |
| `npm test` | Unit tests, and end-to-end tests against the running app in mock mode |
| `npm run typecheck`, `npm run lint` | Checks |
| `npm run build` | SDK, widget and production build |

## Design decisions

- **No custom body or pose algorithm.** Gemini keeps both when it edits the shopper's own photo. The only algorithm of ours is size suggestion (`src/lib/size.ts`), because the image shows style, not fit.
- **Limits** are checked inside a database lock in `src/lib/tryon.ts`: per brand and month, per shopper and day, and `TRYON_DAILY_BUDGET` for the whole platform. At a limit try-on pauses; there are no overage charges. Failed looks are not counted.
- **Privacy.** Shopper photos and looks are private files behind links that expire, and brands never see them. Pop-up and API photos are never written to disk, and those looks are deleted after 7 days. Gemini is called with `store: false`.
- **Rate limits are in memory**, so run one process. Running several needs a shared store.

## Going live

1. Set every value in `.env.example` on the host. `NODE_ENV=production` refuses the mock AI and mock payments. `SITE_URL` must also be set while building.
2. Point `STORAGE_DIR` at a folder that deploys do not overwrite, and back it up with the database.
3. In Razorpay, create three monthly plans at the prices in `src/lib/plans.ts` and set their ids. Add a webhook to `/api/razorpay/webhook` for the `subscription.*` events.
4. The proxy in front must set `X-Forwarded-For` itself; rate limits rely on it.
5. Have the privacy and terms pages reviewed. They describe how the code behaves, not legal advice.
6. The SDK's default address is `https://ai.mahukaa.com`. Change it in `sdk/src` if you use another, then run `npm publish -w @mahukaa/tryon`.
