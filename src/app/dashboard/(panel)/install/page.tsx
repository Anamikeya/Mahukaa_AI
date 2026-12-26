import { desc, eq } from "drizzle-orm";
import { Install } from "@/components/dash/forms";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { pageBrand } from "@/lib/auth";
import { listGarments } from "@/lib/garments";
import { siteUrl } from "@/lib/site";

export default async function Page() {
  const { brand } = await pageBrand();
  const [keys, [g]] = await Promise.all([db.select().from(apiKeys).where(eq(apiKeys.brandId, brand.id)).orderBy(desc(apiKeys.id)), listGarments(brand.id, 1)]);
  return <Install origin={siteUrl()} domains={brand.domains} publicKey={keys.find((k) => k.kind === "public")?.display ?? null} sample={(g?.sku ?? "YOUR-SKU").replace(/"/g, "&quot;")}
    keys={keys.map((k) => ({ id: k.id, kind: k.kind, display: k.display, used: k.lastUsedAt ? `last used ${k.lastUsedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : "not used yet" }))} />;
}
