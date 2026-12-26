import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/AccountActions";
import { SiteHeader } from "@/components/Site";
import { getBrandOf, getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Account", robots: { index: false } };
export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/login?next=/account");
  const brand = await getBrandOf(u.id);
  return <div className="min-h-dvh bg-cream"><SiteHeader /><main className="wrap max-w-2xl py-8"><div className="card grid gap-6 !rounded-[2rem] p-7"><div><h1 className="text-3xl">{u.name}</h1><p className="text-muted">{u.email}</p></div><p>{brand ? <Link href="/dashboard" className="link">Open the {brand.name} dashboard</Link> : <Link href="/brands" className="link">Sell clothes? Set up your brand</Link>}</p><AccountActions /></div><Link href="/tryon?view=profile" className="link mt-5 inline-block">Back to your profile</Link></main></div>;
}
