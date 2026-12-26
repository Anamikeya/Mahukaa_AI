import { Settings } from "@/components/dash/forms";
import { pageBrand } from "@/lib/auth";
export default async function Page() { const { brand: b } = await pageBrand(); return <Settings brand={{ name: b.name, website: b.website ?? "", inWardrobe: b.inWardrobe, sizeChart: b.sizeChart }} />; }
