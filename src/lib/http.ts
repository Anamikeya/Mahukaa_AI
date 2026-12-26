import "server-only";
import { headers } from "next/headers";
import type { ZodType } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = "invalid_request") { super(message); }
}
/** Wraps a route: thrown HttpErrors become JSON, anything else is logged and hidden. */
export function route<A extends unknown[]>(fn: (req: Request, ...a: A) => Promise<Response>) {
  return async (req: Request, ...a: A) => {
    try { return await fn(req, ...a); } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
      console.error(req.method, new URL(req.url).pathname, e);
      return Response.json({ error: { code: "server_error", message: "Something went wrong on our side. Please try again." } }, { status: 500 });
    }
  };
}
export const ok = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Cookie-authenticated writes must come from our own pages. */
export function assertSameOrigin(req: Request) {
  const site = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
  if (site ? site === "same-origin" : origin && new URL(origin).host === req.headers.get("host")) return;
  throw new HttpError(403, "Forbidden", "forbidden");
}
export async function body<T>(req: Request, schema: ZodType<T>, maxBytes = 200_000): Promise<T> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw new HttpError(413, "Request is too large.", "too_large");
  const r = schema.safeParse(await req.json().catch(() => null));
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}`);
  }
  return r.data;
}
export async function form(req: Request, maxBytes = 11 * 1024 * 1024) {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw new HttpError(413, "This photo is too large. Please use one under 10 MB.", "too_large");
  const fd = await req.formData().catch(() => null);
  if (!fd) throw new HttpError(400, "Expected a form upload.");
  return fd;
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 60);
}
// In memory: the app runs as one Node process.
const hits = new Map<string, number[]>();
export function throttle(key: string, max: number, seconds: number) {
  const now = Date.now(), list = (hits.get(key) ?? []).filter((t) => now - t < seconds * 1000);
  if (list.length >= max) throw new HttpError(429, "Too many attempts. Please wait a moment and try again.", "rate_limited");
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 3_600_000) hits.delete(k);
}
