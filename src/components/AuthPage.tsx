"use client";
import { useRouter } from "next/navigation";
import { AuthForm } from "./AuthForm";
import { Logo } from "./ui";

export const Shell = ({ children }: { children: React.ReactNode }) => (
  <main className="grid min-h-dvh content-center justify-items-center gap-6 bg-cream px-4 py-10">
    <Logo /><div className="w-full max-w-md rounded-[2rem] bg-white p-6 shadow-lift sm:p-8">{children}</div>
  </main>
);
export function AuthPage({ start, next }: { start: "signup" | "login"; next: string }) {
  const router = useRouter();
  return <Shell><AuthForm start={start} onDone={() => { router.push(next); router.refresh(); }} /></Shell>;
}
