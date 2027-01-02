/** Shared by the end-to-end tests, which run against "npm run test:server", which never calls the paid AI. Each file makes its own accounts and removes them. */
import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, like } from "drizzle-orm";
import sharp from "sharp";
import { expect } from "vitest";
import { Mahukaa } from "../sdk/src/index";
import { closeDb, db } from "../src/db";
import { apiKeys, brands, clicks, garments, ledger, likes, payments, photos, tryons, users } from "../src/db/schema";

export const BASE = process.env.SITE_URL ?? "http://localhost:3200", run = randomBytes(5).toString("hex"), mail = (n: string) => `e2e-${run}-${n}@example.test`;
export const pic = (color: string, w = 600, h = 800) => sharp({ create: { width: w, height: h, channels: 3, background: color } }).jpeg().toBuffer();

export class Person {
  cookie = "";
  async call(path: string, o: { method?: string; json?: unknown; form?: FormData; headers?: Record<string, string> } = {}) {
    const r = await fetch(BASE + path, { method: o.method ?? (o.json || o.form ? "POST" : "GET"), redirect: "manual", body: o.form ?? (o.json ? JSON.stringify(o.json) : undefined), headers: { Origin: BASE, Cookie: this.cookie, "x-forwarded-for": this.ip, ...(o.json ? { "Content-Type": "application/json" } : {}), ...o.headers } });
    const set = r.headers.getSetCookie().find((c) => c.startsWith("mk_ai=")); if (set) this.cookie = set.split(";")[0];
    const type = r.headers.get("content-type") ?? "";
    return { status: r.status, headers: r.headers, body: type.includes("json") ? await r.json() : type.startsWith("image/") ? null : await r.text() };
  }
  constructor(readonly ip = `203.0.113.${Math.floor(Math.random() * 250)}-${Math.random()}`) {}
  async join(n: string) { const r = await this.call("/api/auth/signup", { json: { name: n, email: mail(n), password: "correct-horse", adult: true } }); expect(r.status, JSON.stringify(r.body)).toBe(201); return this; }
  async photo(color = "#a99") { const fd = new FormData(); fd.set("photo", new File([new Uint8Array(await pic(color))], "me.jpg", { type: "image/jpeg" })); return this.call("/api/photos", { form: fd }); }
  async done(id: string) { for (let i = 0; i < 40; i++) { const r = await this.call(`/api/looks/${id}`); if (r.body.look.status !== "processing") return r.body.look; await new Promise((s) => setTimeout(s, 400)); } throw new Error("timed out"); }
}

/** A brand with one garment, SKU RED/01. */
export async function makeBrand() {
  const owner = await new Person().join("owner");
  expect((await owner.call("/api/brand", { json: { name: `E2E ${run}`, website: "https://shop.example.com" } })).status).toBe(201);
  const sk = (await owner.call("/api/brand/keys", { json: { kind: "secret" } })).body.key as string;
  const brandId = (await db.select().from(brands).where(eq(brands.name, `E2E ${run}`)))[0].id;
  const pk = (await db.select().from(apiKeys).where(and(eq(apiKeys.brandId, brandId), eq(apiKeys.kind, "public"))))[0].display;
  await db.update(brands).set({ bonusTryons: 0 }).where(eq(brands.id, brandId)); // some tests count the plan's own try-ons only
  const api = new Mahukaa({ apiKey: sk, baseUrl: BASE });
  const g = await api.garments.upsert({ sku: "RED/01", title: "Test Anarkali", price: 2499.5, tags: ["wedding"], product_url: "https://shop.example.com/red", image: await pic("#a00") });
  expect(g).toMatchObject({ sku: "RED/01", price: 2499.5, category: "full", status: "active" });
  return { owner, api, pk, brandId, gid: g.id };
}
export async function cleanUp() {
  const mine = (await db.select({ id: users.id }).from(users).where(like(users.email, `e2e-${run}-%`))).map((u) => u.id);
  const bs = mine.length ? (await db.select({ id: brands.id }).from(brands).where(inArray(brands.ownerId, mine))).map((b) => b.id) : [];
  const rm = (area: string, f: string | null) => f && fs.rm(path.resolve(process.env.STORAGE_DIR ?? "./storage", area, f), { force: true });
  if (bs.length) {
    for (const g of await db.select().from(garments).where(inArray(garments.brandId, bs))) await rm("garments", g.image);
    for (const t of await db.select().from(tryons).where(inArray(tryons.brandId, bs))) await rm("private", t.result);
    for (const t of [garments, tryons, clicks, apiKeys, ledger]) await db.delete(t).where(inArray(t.brandId, bs));
  }
  if (mine.length) {
    for (const p of await db.select().from(photos).where(inArray(photos.userId, mine))) await rm("private", p.file);
    await db.delete(payments).where(inArray(payments.userId, mine));
    await db.delete(likes).where(inArray(likes.userId, mine));
    await db.delete(photos).where(inArray(photos.userId, mine)); await db.delete(brands).where(inArray(brands.ownerId, mine)); await db.delete(users).where(inArray(users.id, mine));
  }
  await closeDb();
}
