import type { Metadata } from "next";
import { Wardrobe } from "@/components/Wardrobe";
import { provider } from "@/lib/ai";
import { getUser } from "@/lib/auth";
import { featuredFirst, mixBrands, PAGE, piece, shopsOf } from "@/lib/closet";
import { publicClothes, shopperLimit } from "@/lib/tryon";

export const metadata: Metadata = { title: "Your wardrobe", alternates: { canonical: "/tryon" } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const [user, rows] = await Promise.all([getUser(), publicClothes()]);
  const mixed = mixBrands(rows), all = featuredFirst(mixed), wanted = all.findIndex((r) => r.g.publicId === one("piece"));
  // A piece someone linked to is always on the rail, even when it is far down the list.
  const shown = wanted >= PAGE ? [all[wanted], ...all.slice(0, PAGE - 1)] : all.slice(0, PAGE);
  return <Wardrobe user={user && { name: user.name, measurements: user.measurements }} pieces={shown.map((r) => piece(r, user?.measurements))} shops={shopsOf(mixed)} day={Math.floor(new Date().getTime() / 864e5)} add={one("add") === "1"} limit={shopperLimit()} demo={provider() === "mock"} />;
}
