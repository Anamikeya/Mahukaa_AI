"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthForm } from "./AuthForm";
import { Logo } from "./ui";

export const Shell = ({ children }: { children: React.ReactNode }) => (
  <main className="grid min-h-dvh content-center justify-items-center gap-6 bg-cream px-4 py-10">
    <Logo /><div className="w-full max-w-md rounded-[2rem] bg-white p-6 shadow-lift sm:p-8">{children}</div>
  </main>
);
export function AuthPage({ start, next }: { start: "signup" | "login"; next: string }) {
  const router = useRouter(), brand = next.startsWith("/dashboard");
  return <Shell><AuthForm key={String(brand)} start={start} brand={brand} onDone={() => { router.push(next); router.refresh(); }} />
    <p className="mt-5 border-t border-line pt-4 text-center text-muted">{brand ? <>Here to try on clothes? <Link href="/tryon" className="link">Open wardrobe</Link></> : <>Do you sell clothes? <Link href="/login?next=/dashboard" className="link">Brand login</Link></>}</p></Shell>;
}
