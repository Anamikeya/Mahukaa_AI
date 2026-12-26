import type { Metadata } from "next";
import { AuthPage } from "@/components/AuthPage";
import { safeNext } from "@/lib/next";

export const metadata: Metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthPage start="login" next={safeNext((await searchParams).next)} />;
}
