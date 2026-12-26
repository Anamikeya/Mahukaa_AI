import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Mahukaa } from "../sdk/src/index";
import { db } from "../src/db";
import { brands, clicks, users } from "../src/db/schema";
import { cleanUp, mail, makeBrand, Person, run } from "./helpers";

const shopper = new Person(), stranger = new Person();
let api: Mahukaa, brandId = 0, gid = "", photoId = "", lookId = "", lookUrl = "";
beforeAll(async () => { const [b] = await Promise.all([makeBrand(), shopper.join("shopper"), stranger.join("stranger")]); ({ api, brandId, gid } = b); });
afterAll(cleanUp);

describe("accounts", () => {
  it("refuses under-18s, duplicates and wrong passwords", async () => {
    const p = new Person();
    expect((await p.call("/api/auth/signup", { json: { name: "x", email: mail("x"), password: "correct-horse", adult: false } })).status).toBe(400);
    expect((await p.call("/api/auth/signup", { json: { name: "x", email: mail("owner"), password: "correct-horse", adult: true } })).body.error.code).toBe("email_taken");
    expect((await p.call("/api/auth/login", { json: { email: mail("owner"), password: "nope" } })).status).toBe(401);
  });
  it("blocks requests from other sites and signed-out visitors", async () => {
    expect((await shopper.call("/api/me", { method: "PATCH", json: { bust: 36 }, headers: { Origin: "https://evil.example" } })).status).toBe(403);
    for (const path of ["/api/photos", "/api/looks"]) expect((await new Person().call(path)).status).toBe(401);
    expect((await shopper.call("/admin")).status).toBe(404);
    expect((await shopper.call(`/api/admin/brands/${brandId}`, { method: "PATCH", json: { status: "approved" } })).status).toBe(404);
  });
});

describe("shopper wardrobe", () => {
  it("hides brands until they are approved", async () => {
    const seen = async () => (await shopper.call(`/api/closet?brand=e2e-${run}`)).body.pieces.length;
    expect(await seen()).toBe(0);
    await db.update(brands).set({ status: "approved" }).where(eq(brands.id, brandId));
    expect(await seen()).toBe(1);
  });
  it("suggests a size from saved measurements", async () => {
    expect((await shopper.call("/api/me", { method: "PATCH", json: { bust: 36, waist: 30, hip: 39 } })).status).toBe(200);
    expect((await shopper.call(`/api/closet?brand=e2e-${run}`)).body.pieces[0].size.size).toBe("M");
  });
  it("makes a look, shows it again for free, and mixes pieces", async () => {
    const up = await shopper.photo(); expect(up.status).toBe(201); photoId = up.body.photo.id;
    const s = await shopper.call("/api/looks", { json: { garment: gid, photo: photoId } }); expect(s.status, JSON.stringify(s.body)).toBe(202);
    lookId = s.body.look.id; const done = await shopper.done(lookId); expect(done.status).toBe("completed"); lookUrl = done.image_url;
    expect((await shopper.call(lookUrl)).status).toBe(200);
    const again = await shopper.call("/api/looks", { json: { garment: gid, photo: photoId } });
    expect(again.body).toMatchObject({ reused: true, look: { id: lookId } });
    const mix = await shopper.call("/api/looks", { json: { garment: gid, look: lookId } }); expect(mix.status).toBe(202);
    expect((await shopper.done(mix.body.look.id)).status).toBe("completed");
  });
  it("keeps photos and looks private", async () => {
    expect((await stranger.call(`/api/looks/${lookId}`)).status).toBe(404);
    expect((await stranger.call("/api/looks", { json: { garment: gid, photo: photoId } })).status).toBe(404);
    expect((await stranger.call(`/api/photos/${photoId}`, { method: "DELETE" })).status).toBe(404);
    expect((await stranger.call(lookUrl.split("?")[0])).status).toBe(404);
    await expect(api.tryons.get(lookId)).rejects.toMatchObject({ status: 404 }); // not even the brand
  });
  it("counts Buy presses", async () => { const r = await shopper.call(`/go/${gid}`); expect(r.status).toBe(302); expect(r.headers.get("location")).toBe("https://shop.example.com/red"); expect((await db.select().from(clicks).where(eq(clicks.brandId, brandId))).length).toBe(1); });
  it("really deletes", async () => {
    expect((await shopper.call(`/api/looks/${lookId}`, { method: "DELETE" })).status).toBe(200);
    expect((await shopper.call(lookUrl)).status).toBe(404);
    expect((await shopper.call("/api/auth/delete", { json: { password: "correct-horse" } })).status).toBe(200);
    expect((await shopper.call("/api/photos")).status).toBe(401);
    expect((await db.select().from(users).where(eq(users.email, mail("shopper")))).length).toBe(0);
  });
});
