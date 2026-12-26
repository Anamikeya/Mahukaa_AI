import { checkSigned, isFileName, read } from "@/lib/storage";

export async function GET(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params, s = new URL(req.url).searchParams;
  const data = isFileName(name) && checkSigned(name, s.get("e"), s.get("s")) ? await read("private", name).catch(() => null) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" } });
}
