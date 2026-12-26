import type { Metadata } from "next";
import { Embed } from "@/components/Embed";
import { provider } from "@/lib/ai";

export const metadata: Metadata = { title: "Try it on", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ key?: string | string[] }> }) {
  const { key } = await searchParams;
  return <Embed apiKey={typeof key === "string" ? key : ""} demo={provider() === "mock"} />;
}
