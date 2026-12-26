/**
 * Puts Mahukaa on the platform as its first brand. The account and brand are created in the database; the clothes go
 * in through the public API and SDK, exactly as another brand's would. Safe to run again.
 *   npm run seed -- [path to the Mahukaa store project]     (the app must be running)
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { Mahukaa } from "../sdk/src/index";
import { closeDb, db } from "../src/db";
import { apiKeys, brands, users } from "../src/db/schema";
import { DEFAULT_CHART } from "../src/lib/size";
import { createHash } from "node:crypto";

const store = path.resolve(process.argv[2] ?? "../Mahukaa"), email = "brand@mahukaa.test";
type P = { title: string; handle: string; product_type: string; tags: string[]; variants: { sku: string | null; price: string }[] };
const all = JSON.parse(readFileSync(path.join(store, "scripts/data/products.json"), "utf8")) as P[];
const photo = (p: P) => path.join(store, "storage/media/products", p.handle, "1-1200.webp");
const clothes = all.filter((p) => existsSync(photo(p)) && !/hamam|hammam|towel|bowl|peshtemal|soap|kese|basin|sink|drain/i.test(p.title));

let [u] = await db.select().from(users).where(eq(users.email, email));
if (!u) {
  const password = randomBytes(9).toString("base64url");
  await db.insert(users).values({ email, name: "Mahukaa", password: await bcrypt.hash(password, 11), consentAt: new Date() });
  [u] = await db.select().from(users).where(eq(users.email, email));
  console.log(`Brand login: ${email} / ${password}  (shown once)`);
}
let [b] = await db.select().from(brands).where(eq(brands.ownerId, u.id));
if (!b) {
  const now = new Date();
  await db.insert(brands).values({ ownerId: u.id, name: "Mahukaa", slug: "mahukaa", website: "https://mahukaa.com", status: "approved", plan: "scale", billing: "house", domains: ["mahukaa.com", "localhost"], sizeChart: DEFAULT_CHART, periodStart: now, periodEnd: now });
  [b] = await db.select().from(brands).where(eq(brands.ownerId, u.id));
}
// A key just for this run, removed at the end.
const key = `mk_sk_${randomBytes(24).toString("base64url")}`, hash = createHash("sha256").update(key).digest("hex");
await db.insert(apiKeys).values({ brandId: b.id, kind: "secret", hash, display: "seed" });
if (!(await db.select().from(apiKeys).where(and(eq(apiKeys.brandId, b.id), eq(apiKeys.kind, "public")))).length) {
  const pk = `mk_pk_${randomBytes(24).toString("base64url")}`;
  await db.insert(apiKeys).values({ brandId: b.id, kind: "public", hash: createHash("sha256").update(pk).digest("hex"), display: pk });
}
try {
  const mahukaa = new Mahukaa({ apiKey: key, baseUrl: process.env.SITE_URL }), queue = [...clothes].reverse(); let n = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const kind = /pant|palazzo|trouser|skirt|dupatta|set|suit|dress|gown|lehenga|anarkali|sharara|saree|co-?ord/i.test(p.title) ? "full" : /kurti|kurta|top|shirt|tunic|blouse/i.test(p.title) ? "top" : "full";
      await mahukaa.garments.upsert({ sku: p.handle.slice(0, 100), title: p.title.trim().slice(0, 200), category: kind, price: Number(p.variants[0].price), product_url: `https://mahukaa.com/products/${p.handle}`, tags: [p.product_type, ...p.tags].map((t) => t.trim().toLowerCase().slice(0, 40)).filter(Boolean).slice(0, 8), image: readFileSync(photo(p)) });
      n++;
    }
  }));
  // Anything on the rail that is not in this list, such as an item since removed from the store, comes off.
  const keep = new Set(clothes.map((p) => p.handle.slice(0, 100)));
  for (const g of (await Promise.all([0, 100, 200].map((offset) => mahukaa.garments.list({ limit: 100, offset })))).flatMap((r) => r.data)) if (!keep.has(g.sku)) { await mahukaa.garments.delete(g.id); console.log(`Removed: ${g.title}`); }
  console.log(`${n} of ${all.length} store products are on the rail.`, (await mahukaa.usage()).clothes);
} finally { await db.delete(apiKeys).where(eq(apiKeys.hash, hash)); await closeDb(); }
