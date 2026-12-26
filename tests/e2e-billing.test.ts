import { createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Mahukaa } from "../sdk/src/index";
import { db } from "../src/db";
import { brands, tryons } from "../src/db/schema";
import { PLANS } from "../src/lib/plans";
import { BASE, cleanUp, makeBrand, Person, pic } from "./helpers";

let owner: Person, api: Mahukaa, pk = "", brandId = 0;
beforeAll(async () => { ({ owner, api, pk, brandId } = await makeBrand()); });
afterAll(cleanUp);

describe("limits and billing", () => {
  it("never goes past the plan, even with many requests at once", async () => {
    const { tryons: q } = await api.usage(), room = q.limit - q.used, person = await pic("#def");
    expect(q.limit).toBe(25);
    const fill = Array.from({ length: room - 2 }, () => ({ publicId: randomBytes(16).toString("hex"), brandId, garmentId: 0, source: "api", status: "completed" })); await db.insert(tryons).values(fill);
    const r = await Promise.allSettled(Array.from({ length: 6 }, () => api.tryons.create({ garment: "RED/01", personImage: person, consent: true })));
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(2);
    expect(r.filter((x) => x.status === "rejected").every((x) => (x as PromiseRejectedResult).reason.code === "quota_used")).toBe(true);
  });
  it("starts a fresh allowance on a paid plan and stops when it ends", async () => {
    await new Promise((r) => setTimeout(r, 1600)); // dates are stored in whole seconds
    expect((await owner.call("/api/brand/billing", { json: { action: "subscribe", plan: "starter" } })).body.mode).toBe("mock");
    expect(await api.usage()).toMatchObject({ plan: "starter", active: true, tryons: { used: 0, limit: PLANS.starter.tryons } });
    expect((await owner.call("/api/brand/billing", { json: { action: "cancel" } })).status).toBe(200); expect((await api.usage()).active).toBe(true);
    await db.update(brands).set({ periodEnd: new Date(Date.now() - 1000) }).where(eq(brands.id, brandId));
    await expect(api.tryons.create({ garment: "RED/01", personImage: await pic("#def"), consent: true })).rejects.toMatchObject({ status: 402, code: "plan_inactive" });
    expect((await new Person().call("/api/widget/session", { json: { key: pk, sku: "RED/01" } })).status).toBe(403);
  });
  it("refuses unsigned payment messages", async () => {
    const body = JSON.stringify({ payload: { subscription: { entity: { id: "sub_x" } } } });
    expect((await fetch(`${BASE}/api/razorpay/webhook`, { method: "POST", body, headers: { "x-razorpay-signature": createHmac("sha256", "guess").update(body).digest("hex") } })).status).toBe(400);
    expect((await owner.call("/api/brand/billing", { json: { action: "verify", payment: "p", subscription: "sub_x", signature: "x" } })).status).toBe(400);
  });
});
