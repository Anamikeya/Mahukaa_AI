import { Clothes } from "@/components/dash/Clothes";
import { pageBrand } from "@/lib/auth";
import { countGarments, listGarments, publicGarment } from "@/lib/garments";
import { FEES, isLive, planOf } from "@/lib/plans";

const SIZE = 40;
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { brand } = await pageBrand(), total = await countGarments(brand.id), pages = Math.max(1, Math.ceil(total / SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number((await searchParams).page)) || 1));
  return <Clothes items={(await listGarments(brand.id, SIZE, (page - 1) * SIZE)).map(publicGarment)} total={total} max={planOf(brand).clothes} page={page} pages={pages} feature={FEES.feature} unseen={brand.status === "pending" ? "Waiting for shop approval" : brand.status !== "approved" || !isLive(brand) ? "Not shown to shoppers" : brand.inWardrobe ? "" : "Wardrobe is off in Settings"} />;
}
