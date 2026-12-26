import type { Metadata } from "next";
import { Wardrobe } from "@/components/Wardrobe";
import { provider } from "@/lib/ai";
import { getUser } from "@/lib/auth";
import { featuredFirst, mixBrands, PAGE, piece } from "@/lib/closet";
import { publicClothes, shopperLimit } from "@/lib/tryon";

export const metadata: Metadata = { title: "Your wardrobe", alternates: { canonical: "/tryon" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const [user, rows] = await Promise.all([getUser(), publicClothes()]);
  const brands = [...new Map(rows.map((r) => [r.b.slug, r.b.name]))].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
  const brand = brands.some((b) => b.slug === one("brand")) ? one("brand") : "";
  const all = featuredFirst(mixBrands(rows.filter((r) => !brand || r.b.slug === brand))), wanted = all.findIndex((r) => r.g.publicId === one("piece"));
  // A piece someone linked to is always on the rail, even when it is far down the list.
  const shown = wanted >= PAGE ? [all[wanted], ...all.slice(0, PAGE - 1)] : all.slice(0, PAGE);
  return <Wardrobe user={user && { name: user.name, measurements: user.measurements }} pieces={shown.map((r) => piece(r, user?.measurements))} total={all.length} day={Math.floor(new Date().getTime() / 864e5)} brands={brands} brand={brand} add={one("add") === "1"} limit={shopperLimit()} demo={provider() === "mock"} />;
}
