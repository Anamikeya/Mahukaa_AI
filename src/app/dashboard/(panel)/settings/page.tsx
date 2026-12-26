import { Settings } from "@/components/dash/forms";
import { pageBrand } from "@/lib/auth";
export default async function Page() { const { brand: b } = await pageBrand(); return <Settings brand={{ name: b.name, website: b.website ?? "", whatsapp: b.whatsapp ?? "", about: b.about ?? "", inWardrobe: b.inWardrobe, sizeChart: b.sizeChart }} />; }
