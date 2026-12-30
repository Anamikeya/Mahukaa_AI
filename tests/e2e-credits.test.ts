import { createHmac, randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/db";
import { brands, ledger, payments, tryons, users } from "../src/db/schema";
import { monthPaise } from "../src/lib/plans";
import { syncOrder } from "../src/lib/wallet";
import { cleanUp, mail, makeBrand, Person, pic, run } from "./helpers";

let owner: Person, brandId = 0, pk = "", gid = "", photo = "", userId = 0; const shopper = new Person();
const credits = async () => (await db.select().from(users).where(eq(users.id, userId)))[0].credits;
const brand = async () => (await db.select().from(brands).where(eq(brands.id, brandId)))[0];
const rows = (n: number, o: object) => db.insert(tryons).values(Array.from({ length: n }, () => ({ publicId: randomBytes(16).toString("hex"), brandId, garmentId: 0, source: "api", status: "completed", ...o })));
beforeAll(async () => {
  const [b] = await Promise.all([makeBrand(), shopper.join("buyer")]); ({ owner, brandId, pk, gid } = b);
  await db.update(brands).set({ status: "approved" }).where(eq(brands.id, brandId));
  userId = (await db.select().from(users).where(eq(users.email, mail("buyer"))))[0].id;
  photo = (await shopper.photo()).body.photo.id;
  await shopper.call("/api/looks/none/cancel", { method: "POST" }); // the dev server builds this route on first use, which can outlast the time allowed to cancel
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
afterAll(cleanUp);
const look = (o: object = {}) => shopper.call("/api/looks", { json: { garment: gid, photo, ...o } });

describe("cancelling and bought try-ons", () => {
  it("cancels free before the drawing starts, and only for its owner", async () => {
    const s = await look(); expect(s.status, JSON.stringify(s.body)).toBe(202); expect(s.body).toMatchObject({ left: 9, credits: 0 }); expect(s.body.cancel_ms).toBeGreaterThan(0);
    const at = `/api/looks/${s.body.look.id}/cancel`;
    expect((await owner.call(at, { method: "POST" })).status).toBe(404);
    expect((await shopper.call(at, { method: "POST" })).status).toBe(200);
    expect((await shopper.call(at, { method: "POST" })).status).toBe(409); // once only
    await new Promise((r) => setTimeout(r, 2500));
    const [t] = await db.select().from(tryons).where(eq(tryons.publicId, s.body.look.id)); expect(t).toMatchObject({ status: "failed", drawingAt: null, result: null });
    expect((await shopper.call("/api/looks")).body.left).toBe(10);
  });
  it("sells only the packs shown", async () => {
    const buy = (tryons: number) => shopper.call("/api/credits", { json: { action: "buy", tryons } });
    expect((await buy(7)).status).toBe(400); expect((await new Person().call("/api/credits", { json: { action: "buy", tryons: 10 } })).status).toBe(401);
    expect((await shopper.call("/api/credits", { json: { action: "verify", order: "order_x", payment: "p", signature: "x" } })).status).toBe(400);
    expect((await buy(10)).body.mode).toBe("mock"); expect(await credits()).toBe(10);
    const page = await shopper.call("/credits"); expect(page.status).toBe(200); expect(page.body).toContain("Your purchases");
    expect((await new Person().call("/credits")).status).toBe(307);
  });
  it("uses a bought one when the brand has none left, but only if the shopper agrees", async () => {
    await rows(25, {});
    expect((await look()).body.error.code).toBe("quota_used"); expect(await credits()).toBe(10);
    const s = await look({ credit: true }); expect(s.status, JSON.stringify(s.body)).toBe(202); expect(await credits()).toBe(9); expect(s.body).toMatchObject({ left: 19, free: 10, credits: 9 });
    expect((await shopper.call(`/api/looks/${s.body.look.id}/cancel`, { method: "POST" })).status).toBe(200); expect(await credits()).toBe(10); // given back
  });
  it("uses free ones first, then bought ones, and will not cancel once drawing", async () => {
    await rows(10, { userId });
    const s = await look(); expect(s.status, JSON.stringify(s.body)).toBe(202); expect(s.body).toMatchObject({ left: 9, free: 0, credits: 9 });
    await new Promise((r) => setTimeout(r, 2500));
    expect((await shopper.call(`/api/looks/${s.body.look.id}/cancel`, { method: "POST" })).body.error?.code).toBe("too_late");
    expect((await shopper.done(s.body.look.id)).status).toBe("completed"); expect(await credits()).toBe(9);
    await db.update(users).set({ credits: 1 }).where(eq(users.id, userId));
    const r = await Promise.all([1, 2, 3].map(() => shopper.call("/api/looks", { json: { garment: gid, look: s.body.look.id } })));
    expect(r.filter((x) => x.status === 202)).toHaveLength(1); expect(await credits()).toBe(0);
    expect((await look({ look: undefined })).body.reused).toBe(true); // seeing it again stays free
  });
});

describe("one month at a time", () => {
  it("turns the plan on, extends it, and stops at the end", async () => {
    const act = (action: string, plan = "starter") => owner.call("/api/brand/billing", { json: { action, plan } });
    expect((await act("month")).body.mode).toBe("mock");
    const a = await brand(); expect(a).toMatchObject({ plan: "starter", billing: "month", subscriptionId: null }); expect(Math.round((a.periodEnd.getTime() - Date.now()) / 864e5)).toBe(30);
    expect((await act("month")).status).toBe(200); expect(Math.round(((await brand()).periodEnd.getTime() - Date.now()) / 864e5)).toBe(60);
    expect((await act("month")).body.error.code).toBe("paid_ahead"); expect((await act("cancel")).status).toBe(400);
    await db.update(brands).set({ periodEnd: new Date(Date.now() + 2 * 864e5) }).where(eq(brands.id, brandId));
    const page = await owner.call("/dashboard/plan"); expect(page.body).toContain("does not renew by itself"); expect(page.body).toContain("Pay for another month");
    expect((await act("subscribe", "growth")).status).toBe(200); expect((await act("month")).body.error.code).toBe("renews");
  });
  it("trusts Razorpay, not the browser, and gives each payment once", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_x"); vi.stubEnv("RAZORPAY_KEY_SECRET", "x");
    const orders: Record<string, object> = {}, id = (n: string) => `order_${run}${n}`, asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => { asked.push(u); return Response.json(u.includes("/cancel") ? {} : orders[u.split("/").pop()!]); });
    const put = (n: string, status: string, amount: number, notes: object) => { orders[id(n)] = { id: id(n), status, amount, notes }; };
    put("a", "paid", 14900, { user_id: String(userId), credits: "25" }); put("b", "created", 5900, { user_id: String(userId), credits: "10" });
    put("c", "paid", monthPaise("scale"), { brand_id: String(brandId), month: "scale" }); put("d", "paid", 59000, { brand_id: String(brandId), wallet: "50000" });
    await db.update(brands).set({ billing: "cancelled", subscriptionId: "sub_old" }).where(eq(brands.id, brandId));
    for (const n of ["a", "a", "b", "c", "c", "d", "d"]) await syncOrder(id(n));
    expect(await credits()).toBe(25); expect(await brand()).toMatchObject({ plan: "scale", billing: "month", wallet: 50000, subscriptionId: null });
    expect(asked.filter((u) => u.endsWith("/subscriptions/sub_old/cancel"))).toHaveLength(1);
    expect(await db.select().from(payments).where(inArray(payments.ref, [id("a"), id("b"), id("c")]))).toHaveLength(2); expect(await db.select().from(ledger).where(eq(ledger.ref, id("d")))).toHaveLength(1);
  });
  it("refuses forged payment confirmations", async () => {
    const signature = createHmac("sha256", "guess").update("order_x|p").digest("hex");
    expect((await owner.call("/api/brand/billing", { json: { action: "paid", order: "order_x", payment: "p", signature } })).status).toBe(400);
  });
});

describe("cancelling elsewhere", () => {
  const drawn = async (id: string) => (await db.select().from(tryons).where(eq(tryons.publicId, id)))[0];
  it("cancels a change in the editor", async () => {
    const p = await new Person().join("editor"), own = (await p.photo()).body.photo.id;
    const made = await p.call("/api/looks", { json: { garment: gid, photo: own } }); expect((await p.done(made.body.look.id)).status).toBe("completed");
    const edit = await p.call(`/api/looks/${made.body.look.id}/edits`, { json: { prompt: "garden", area: "background" } }); expect(edit.status, JSON.stringify(edit.body)).toBe(202); expect(edit.body.left).toBe(8); expect(edit.body.cancel_ms).toBeGreaterThan(0);
    expect((await p.call(`/api/looks/${edit.body.look.id}/cancel`, { method: "POST" })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 2500));
    expect(await drawn(edit.body.look.id)).toMatchObject({ status: "failed", drawingAt: null }); expect((await p.call("/api/looks")).body.left).toBe(9);
  });
  it("cancels in the pop-up on a store's site, and only for the same visitor", async () => {
    const session = async () => { const g = new Person(), s = await g.call("/api/widget/session", { json: { key: pk, sku: "RED/01" } }); expect(s.status).toBe(200); return { g, garment: s.body.garment.id, headers: { Authorization: `Bearer ${s.body.token}` } }; };
    const [a, b] = await Promise.all([session(), session()]);
    await a.g.call("/api/widget/tryons/none/cancel", { method: "POST", headers: a.headers }); // built on first use, as above
    const fd = new FormData(); fd.set("photo", new File([new Uint8Array(await pic("#cba"))], "a.jpg", { type: "image/jpeg" })); fd.set("garment", a.garment); fd.set("consent", "yes");
    const t = await a.g.call("/api/widget/tryons", { form: fd, headers: a.headers }); expect(t.status, JSON.stringify(t.body)).toBe(202); expect(t.body.cancel_ms).toBeGreaterThan(0);
    const at = `/api/widget/tryons/${t.body.id}/cancel`;
    expect((await b.g.call(at, { method: "POST", headers: b.headers })).status).toBe(404); expect((await a.g.call(at, { method: "POST" })).status).toBe(401);
    expect((await a.g.call(at, { method: "POST", headers: a.headers })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 2500)); expect(await drawn(t.body.id)).toMatchObject({ status: "failed", drawingAt: null });
  });
});
