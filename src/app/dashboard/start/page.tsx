import { redirect } from "next/navigation";
import { StartBrand } from "@/components/dash/forms";
import { getBrandOf, getUser } from "@/lib/auth";
import { joinedBrands } from "@/lib/founding";
import { welcome } from "@/lib/plans";

export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/signup?next=/dashboard/start");
  if (await getBrandOf(u.id)) redirect("/dashboard");
  const { days, tryons, left } = welcome(await joinedBrands());
  return <StartBrand days={days} tryons={tryons} founding={left > 0} />;
}
