"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../client";

const TABS = [["/dashboard", "Overview"], ["/dashboard/clothes", "Clothes"], ["/dashboard/install", "Install"], ["/dashboard/plan", "Plan"], ["/dashboard/wallet", "Wallet"], ["/dashboard/settings", "Settings"]];
export function DashNav({ admin }: { admin: boolean }) {
  const at = usePathname();
  return (
    <nav aria-label="Dashboard" className="no-bar -mx-2 flex min-w-0 flex-1 items-center overflow-x-auto max-md:basis-full">
      {[...TABS, ...(admin ? [["/admin", "Admin"]] : [])].map(([href, t]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className={`grid min-h-11 content-center whitespace-nowrap px-3 ${at === href ? "font-medium text-brand underline decoration-2 underline-offset-8" : "text-muted hover:text-ink"}`}>{t}</Link>)}
      <button className="ml-auto min-h-11 whitespace-nowrap px-3 text-muted hover:text-ink" onClick={async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => {}); window.location.replace("/"); }}>Log out</button>
    </nav>
  );
}
