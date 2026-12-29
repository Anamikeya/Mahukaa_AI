import { checkSigned, isFileName, read } from "@/lib/storage";

export async function GET(_req: Request, ctx: { params: Promise<{ name: string; exp: string; sig: string }> }) {
  const { name, exp, sig } = await ctx.params;
  // The visitor only ever sees "Not found". The log says why, without the link itself.
  const missing = (why: string) => { console.warn("private picture not shown:", why); return new Response("Not found", { status: 404 }); };
  if (!isFileName(name)) return missing("bad name");
  if (!checkSigned(name, exp, sig)) return missing(Number(exp) < Date.now() ? "link expired" : "link signature does not match");
  try {
    return new Response(new Uint8Array(await read("private", name)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" } });
  } catch (e) {
    return missing(`file could not be read (${(e as NodeJS.ErrnoException).code ?? "unknown"})`);
  }
}
