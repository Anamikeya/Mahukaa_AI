import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, brands, users, type Brand, type User } from "@/db/schema";
import { HttpError } from "./http";

export function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const newId = () => randomBytes(16).toString("hex");

const COOKIE = "mk_ai", MONTH = 60 * 60 * 24 * 30;
export async function signIn(u: Pick<User, "id" | "sessionVersion">) {
  const token = await new SignJWT({ role: "user", v: u.sessionVersion }).setProtectedHeader({ alg: "HS256" }).setSubject(String(u.id)).setIssuedAt().setExpirationTime(`${MONTH}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MONTH });
}
export const signOut = async () => { (await cookies()).delete(COOKIE); };

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.role !== "user") return null;
    const [u] = await db.select().from(users).where(eq(users.id, Number(payload.sub)));
    return u && u.sessionVersion === payload.v ? u : null;
  } catch { return null; }
}
export async function requireUser() {
  const u = await getUser();
  if (!u) throw new HttpError(401, "Please log in first.", "unauthenticated");
  return u;
}
export async function getBrandOf(userId: number): Promise<Brand | null> {
  const [b] = await db.select().from(brands).where(eq(brands.ownerId, userId));
  return b ?? null;
}
export async function requireBrand() {
  const b = await getBrandOf((await requireUser()).id);
  if (!b) throw new HttpError(403, "Set up your brand first.", "no_brand");
  return b;
}
/** For dashboard pages. */
export async function pageBrand() {
  const u = await getUser();
  if (!u) redirect("/login?next=/dashboard");
  const b = await getBrandOf(u.id);
  if (!b) redirect("/dashboard/start");
  return { user: u, brand: b };
}

/** Creates a key. The secret one is returned once and only its hash is stored. */
export async function createKey(brandId: number, kind: "secret" | "public") {
  const key = `${kind === "secret" ? "mk_sk" : "mk_pk"}_${randomBytes(24).toString("base64url")}`;
  await db.insert(apiKeys).values({ brandId, kind, hash: sha(key), display: kind === "public" ? key : `${key.slice(0, 11)}…${key.slice(-4)}` });
  return key;
}
export async function brandByKey(key: string | null | undefined, kind: "secret" | "public"): Promise<Brand | null> {
  if (!key || key.length > 60 || !key.startsWith(kind === "secret" ? "mk_sk_" : "mk_pk_")) return null;
  const [r] = await db.select({ brand: brands, keyId: apiKeys.id, used: apiKeys.lastUsedAt }).from(apiKeys).innerJoin(brands, eq(brands.id, apiKeys.brandId)).where(eq(apiKeys.hash, sha(key)));
  if (!r) return null;
  if (!r.used || Date.now() - r.used.getTime() > 60_000) await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, r.keyId));
  return r.brand;
}
export async function requireApiBrand(req: Request) {
  const b = await brandByKey(req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""), "secret");
  if (!b) throw new HttpError(401, "Missing or invalid secret API key.", "unauthenticated");
  if (b.status === "suspended") throw new HttpError(403, "This brand is suspended.", "suspended");
  return b;
}

/** The pop-up runs inside brands' sites where cookies are blocked, so guests carry a short-lived token instead. */
export const guestToken = (brandId: number, guestId = newId()) =>
  new SignJWT({ role: "guest", b: brandId }).setProtectedHeader({ alg: "HS256" }).setSubject(guestId).setIssuedAt().setExpirationTime("12h").sign(secret());
export async function requireGuest(req: Request) {
  try {
    const { payload } = await jwtVerify(req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "", secret(), { algorithms: ["HS256"] });
    if (payload.role === "guest" && payload.sub) return { guestId: payload.sub, brandId: Number(payload.b) };
  } catch { /* fall through */ }
  throw new HttpError(401, "This session has expired. Please close and reopen try-on.", "unauthenticated");
}
