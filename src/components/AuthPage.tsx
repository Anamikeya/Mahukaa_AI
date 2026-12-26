"use client";
import { useRouter } from "next/navigation";
import { AuthForm } from "./AuthForm";
import { Logo } from "./ui";

export const Shell = ({ children }: { children: React.ReactNode }) => (
  <main className="on-dark grid min-h-dvh content-center justify-items-center gap-6 bg-night px-4 py-10">
    <Logo light /><div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8">{children}</div>
  </main>
);
export function AuthPage({ start, next }: { start: "signup" | "login"; next: string }) {
  const router = useRouter();
  return <Shell><AuthForm start={start} onDone={() => { router.push(next); router.refresh(); }} /></Shell>;
}
