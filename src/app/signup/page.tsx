import type { Metadata } from "next";
import { AuthPage } from "@/components/AuthPage";
import { safeNext } from "@/lib/next";

export const metadata: Metadata = { title: "Sign up" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthPage start="signup" next={safeNext((await searchParams).next)} />;
}
