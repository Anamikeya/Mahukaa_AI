import { DashNav } from "@/components/dash/nav";
import { Logo } from "@/components/ui";
import { pageBrand } from "@/lib/auth";
import { isLive } from "@/lib/plans";
import Link from "next/link";

const soon = (d: Date) => d.getTime() - Date.now() < 5 * 86_400_000;
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user, brand } = await pageBrand();
  return (
    <div className="min-h-dvh bg-wash">
      <header className="border-b border-line bg-white"><div className="wrap flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 py-2"><Logo /><span className="truncate font-medium">{brand.name}</span><DashNav admin={user.isAdmin} /></div></header>
      <main className="wrap py-8">
        {brand.status === "suspended" ? <p role="alert" className="mb-6 rounded-xl bg-[#fdeceb] p-4">Your brand is suspended, so try-on is off everywhere. Please contact us.</p>
          : !isLive(brand) ? <p role="alert" className="mb-6 rounded-xl bg-[#fdeceb] p-4">{brand.billing === "trial" ? "Your free trial has ended" : "Your plan has ended"}, so your clothes are hidden and try-on is off. <Link href="/dashboard/plan" className="link">Choose a plan</Link></p>
          : brand.billing === "month" && soon(brand.periodEnd) ? <p role="status" className="mb-6 rounded-xl bg-blush p-4">Your plan ends on {brand.periodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "long" })} and does not renew by itself. <Link href="/dashboard/plan" className="link">Pay for another month</Link></p>
          : brand.status === "pending" ? <p className="mb-6 rounded-xl bg-blush p-4">We review new brands before showing them in the public wardrobe. Meanwhile you can add clothes and use Try on on your own site.</p> : null}
        {children}
      </main>
    </div>
  );
}
