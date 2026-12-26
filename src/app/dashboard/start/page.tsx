import { redirect } from "next/navigation";
import { StartBrand } from "@/components/dash/forms";
import { getBrandOf, getUser } from "@/lib/auth";

export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/signup?next=/dashboard/start");
  if (await getBrandOf(u.id)) redirect("/dashboard");
  return <StartBrand />;
}
