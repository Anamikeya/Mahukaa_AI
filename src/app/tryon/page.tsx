import type { Metadata } from "next";
import { Wardrobe } from "@/components/Wardrobe";
import { provider } from "@/lib/ai";
import { getUser } from "@/lib/auth";
import { mixBrands, piece } from "@/lib/closet";
import { publicClothes, shopperLimit } from "@/lib/tryon";

export const metadata: Metadata = { title: "Your 3D wardrobe", alternates: { canonical: "/tryon" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const [user, rows] = await Promise.all([getUser(), publicClothes()]);
  const brands = [...new Map(rows.map((r) => [r.b.slug, r.b.name]))].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
  const brand = brands.some((b) => b.slug === one("brand")) ? one("brand") : "";
  const all = mixBrands(rows.filter((r) => !brand || r.b.slug === brand)), wanted = all.findIndex((r) => r.g.publicId === one("piece"));
  // A piece someone linked to is always on the rail, even when it is far down the list.
  const shown = wanted >= 60 ? [all[wanted], ...all.slice(0, 59)] : all.slice(0, 60);
  return <Wardrobe user={user && { name: user.name, measurements: user.measurements }} pieces={shown.map((r) => piece(r, user?.measurements))} brands={brands} brand={brand} piece={one("piece")} add={one("add") === "1"} limit={shopperLimit()} demo={provider() === "mock"} />;
}
