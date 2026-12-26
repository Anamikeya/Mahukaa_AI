import { NextResponse, type NextRequest } from "next/server";
import { brandByKey } from "@/lib/auth";

/** Security headers. Only the try-on pop-up may be framed, and only by the sites its brand has listed. */
export async function proxy(req: NextRequest) {
  const res = NextResponse.next(), path = req.nextUrl.pathname;
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  let frames = "'self'";
  if (path === "/embed") {
    const brand = await brandByKey(req.nextUrl.searchParams.get("key"), "public");
    for (const d of brand?.domains ?? []) frames += d === "localhost" ? " http://localhost:*" : ` https://${d}${d.startsWith("www.") ? "" : ` https://www.${d}`}`;
  }
  res.headers.set("Content-Security-Policy", `frame-ancestors ${frames}`);
  if (process.env.NODE_ENV === "production") res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}
export const config = { matcher: ["/((?!_next/|media/).*)"] };
