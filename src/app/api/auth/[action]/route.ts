import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands, likes, resets, tryons, users } from "@/db/schema";
import { requireUser, sha, signIn, signOut } from "@/lib/auth";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { sendMail } from "@/lib/mail";
import { erasePhotos, eraseTryons } from "@/lib/tryon";

const email = z.email("Please enter a valid email.").max(190).transform((s) => s.toLowerCase());
const password = z.string().min(8, "Use at least 8 characters.").max(72);
const Signup = z.object({ name: z.string().trim().min(1, "Please enter your name.").max(80), email, password, adult: z.literal(true, "Please confirm you are 18 or older.") });
// Compared against when the email is unknown, so response time does not reveal which emails have accounts.
const DUMMY = bcrypt.hashSync("not-a-real-password", 11);

export const POST = route(async (req: Request, ctx: { params: Promise<{ action: string }> }) => {
  assertSameOrigin(req);
  const { action } = await ctx.params, ip = await clientIp();
  if (action === "logout") { await signOut(); return ok({ ok: true }); }
  throttle(`auth:${ip}`, 20, 600);

  if (action === "signup") {
    const d = await body(req, Signup);
    if ((await db.select({ id: users.id }).from(users).where(eq(users.email, d.email))).length) throw new HttpError(409, "This email already has an account. Try logging in.", "email_taken");
    await db.insert(users).values({ name: d.name, email: d.email, password: await bcrypt.hash(d.password, 11), consentAt: new Date() });
    const [u] = await db.select().from(users).where(eq(users.email, d.email));
    await signIn(u);
    return ok({ ok: true }, 201);
  }
  if (action === "login") {
    const d = await body(req, z.object({ email, password: z.string().max(200) }));
    throttle(`login:${d.email}`, 8, 900);
    const [u] = await db.select().from(users).where(eq(users.email, d.email));
    if (!(await bcrypt.compare(d.password, u?.password ?? DUMMY)) || !u) throw new HttpError(401, "Email or password is incorrect.", "bad_login");
    await signIn(u);
    return ok({ ok: true });
  }
  if (action === "forgot") {
    const d = await body(req, z.object({ email }));
    throttle(`forgot:${d.email}`, 3, 3600);
    const [u] = await db.select().from(users).where(eq(users.email, d.email));
    if (u) {
      const token = randomBytes(32).toString("base64url");
      await db.insert(resets).values({ userId: u.id, tokenHash: sha(token), expiresAt: new Date(Date.now() + 3_600_000) });
      await sendMail(u.email, "Reset your Mahukaa AI password", `Open this link within an hour to choose a new password:\n${process.env.SITE_URL}/reset?token=${token}\n\nIf you did not ask for this, you can ignore this email.`).catch((e) => console.error("mail", e));
    }
    return ok({ ok: true });
  }
  if (action === "reset") {
    const d = await body(req, z.object({ token: z.string().max(100), password }));
    const [r] = await db.select().from(resets).where(and(eq(resets.tokenHash, sha(d.token)), gt(resets.expiresAt, new Date())));
    if (!r) throw new HttpError(400, "This link has expired. Please ask for a new one.", "expired");
    await db.update(users).set({ password: await bcrypt.hash(d.password, 11), sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, r.userId));
    await db.delete(resets).where(eq(resets.userId, r.userId));
    return ok({ ok: true });
  }
  if (action === "delete") {
    const u = await requireUser();
    const d = await body(req, z.object({ password: z.string().max(200) }));
    if (!(await bcrypt.compare(d.password, u.password))) throw new HttpError(401, "Password is incorrect.", "bad_login");
    if ((await db.select({ id: brands.id }).from(brands).where(eq(brands.ownerId, u.id))).length) throw new HttpError(409, "This account owns a brand. Please contact us to close it.", "owns_brand");
    await erasePhotos(u.id);
    await eraseTryons(await db.select().from(tryons).where(eq(tryons.userId, u.id)));
    await db.update(tryons).set({ userId: null }).where(eq(tryons.userId, u.id));
    await db.delete(resets).where(eq(resets.userId, u.id));
    await db.delete(likes).where(eq(likes.userId, u.id));
    await db.delete(users).where(eq(users.id, u.id));
    await signOut();
    return ok({ ok: true });
  }
  throw new HttpError(404, "Not found", "not_found");
});
