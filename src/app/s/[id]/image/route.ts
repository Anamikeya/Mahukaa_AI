import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tryons } from "@/db/schema";
import { read } from "@/lib/storage";

/** The picture on a shared look's page. It stops working the moment the shopper stops sharing. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const [t] = await db.select().from(tryons).where(and(eq(tryons.shareId, (await ctx.params).id), eq(tryons.status, "completed")));
  const data = t?.result ? await read("private", t.result).catch(() => null) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" } });
}
