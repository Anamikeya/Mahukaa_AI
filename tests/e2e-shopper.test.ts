import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Mahukaa } from "../sdk/src/index";
import { db } from "../src/db";
import { brands, clicks, tryons, users } from "../src/db/schema";
import { cleanUp, mail, makeBrand, Person, pic, run } from "./helpers";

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
  let editUrl = "";
  it("edits a look in layers", async () => {
    const at = `/api/looks/${lookId}/edits`;
    expect((await shopper.call(at, { json: { prompt: "gold bag", area: "brush" } })).status).toBe(400);
    const strokes = [{ r: 40, p: [500, 500, 600, 520] }], made = await shopper.call(at, { json: { prompt: "gold bag", area: "brush", strokes } }); expect(made.status, JSON.stringify(made.body)).toBe(202);
    const edit = made.body.look.id; expect((await shopper.done(edit)).status).toBe("completed");
    expect((await shopper.call(at, { json: { prompt: "garden", area: "background", on: "nope" } })).status).toBe(404);
    const design = { layers: [{ kind: "ai", id: "a", edit, name: "gold bag", area: "brush", strokes, on: true, opacity: 0.8 }, { kind: "text", id: "b", text: "Hi", x: 0.5, y: 0.9, size: 9, color: "#ffffff", on: true, opacity: 1 }], tune: { light: 110, contrast: 100, colour: 100 } };
    expect((await shopper.call(at, { method: "PUT", json: design })).status).toBe(200);
    expect((await shopper.call(at, { method: "PUT", json: { ...design, tune: { light: 900 } } })).status).toBe(400);
    const saved = (await shopper.call(at)).body; expect(saved.design).toEqual(design); expect(saved.edits).toHaveLength(1); editUrl = saved.edits[0].image_url;
    const looks = (await shopper.call("/api/looks")).body.looks; expect(looks.some((l: { id: string }) => l.id === edit)).toBe(false); expect(looks.find((l: { id: string }) => l.id === lookId).edited).toBe(true);
    for (const o of [{}, { method: "PUT", json: design }, { json: { prompt: "garden", area: "background" } }]) expect((await stranger.call(at, o)).status).toBe(404);
    expect((await shopper.call("/api/looks", { json: { garment: gid, look: edit } })).status).toBe(404);
  });
  it("saves pieces for later", async () => {
    expect((await new Person().call("/api/likes", { json: { garment: gid, on: true } })).status).toBe(401);
    for (let i = 0; i < 2; i++) expect((await shopper.call("/api/likes", { json: { garment: gid, on: true } })).status).toBe(200);
    const kept = (await shopper.call("/api/likes")).body; expect(kept.ids).toEqual([gid]); expect(kept.pieces[0]).toMatchObject({ id: gid, title: "Test Anarkali" });
    expect((await stranger.call("/api/likes")).body.ids).toEqual([]);
    await shopper.call("/api/likes", { json: { garment: gid, on: false } });
    expect((await shopper.call("/api/likes")).body.ids).toEqual([]);
    // Trying a piece on puts it in the wardrobe, even when the look already exists; emptying the wardrobe keeps the looks.
    expect((await shopper.call("/api/looks", { json: { garment: gid, photo: photoId } })).body.reused).toBe(true);
    expect((await shopper.call("/api/likes")).body.ids).toEqual([gid]);
    expect((await stranger.call("/api/likes", { method: "DELETE" })).status).toBe(200);
    expect((await shopper.call("/api/likes")).body.ids).toEqual([gid]);
    expect((await shopper.call("/api/likes", { method: "DELETE" })).status).toBe(200);
    expect((await shopper.call("/api/likes")).body.ids).toEqual([]);
    expect((await shopper.call("/api/looks")).body.looks.length).toBeGreaterThan(0);
  });
  it("chats with the stylist and writes a post", async () => {
    const chat = await shopper.call("/api/stylist", { json: { messages: [{ role: "user", text: "hello" }, { role: "assistant", text: "Hi! What is the occasion?" }, { role: "user", text: "anarkali for a wedding" }] } });
    expect(chat.status, JSON.stringify(chat.body)).toBe(200); expect(chat.body.reply.length).toBeGreaterThan(5);
    expect(chat.body.pieces.some((x: { id: string }) => x.id === gid)).toBe(true);
    expect((await shopper.call("/api/stylist", { json: { messages: [{ role: "assistant", text: "hi" }] } })).status).toBe(400);
    const post = await shopper.call(`/api/looks/${lookId}/post`, { json: { tone: "fun" } });
    expect(post.body.caption).toContain("Test Anarkali"); expect(post.body.hashtags.length).toBeGreaterThan(0);
    expect((await stranger.call(`/api/looks/${lookId}/post`, { json: { tone: "fun" } })).status).toBe(404);
  });
  it("shares a look by link until the shopper stops", async () => {
    const at = `/api/looks/${lookId}/share`, visitor = new Person();
    expect((await stranger.call(at, { method: "POST" })).status).toBe(404);
    const link = (await shopper.call(at, { method: "POST" })).body.url as string, page = new URL(link).pathname;
    expect((await shopper.call(at, { method: "POST" })).body.url).toBe(link); // the same link every time
    expect((await shopper.call("/api/looks")).body.looks.find((l: { id: string }) => l.id === lookId).share).toBe(link);
    const seen = await visitor.call(page); expect(seen.status).toBe(200); expect(seen.body).toContain("Test Anarkali"); expect(seen.body).not.toContain(mail("shopper"));
    expect((await visitor.call(`${page}/image`)).status).toBe(200);
    expect((await visitor.call(`/go/${gid}?from=share`)).status).toBe(302);
    expect((await db.select().from(clicks).where(eq(clicks.brandId, brandId))).map((c) => c.source)).toEqual(["share"]);
    expect((await stranger.call(at, { method: "DELETE" })).status).toBe(404);
    expect((await shopper.call(at, { method: "DELETE" })).status).toBe(200);
    for (const u of [page, `${page}/image`]) expect((await visitor.call(u)).status).toBe(404);
  });
  it("keeps photos and looks private", async () => {
    expect((await stranger.call(`/api/looks/${lookId}`)).status).toBe(404);
    expect((await stranger.call("/api/looks", { json: { garment: gid, photo: photoId } })).status).toBe(404);
    expect((await stranger.call(`/api/photos/${photoId}`, { method: "DELETE" })).status).toBe(404);
    const parts = lookUrl.split("/"), key = parts.pop()!; // the last part of the address is its key
    expect((await stranger.call(parts.join("/"))).status).toBe(404); // no key
    expect((await stranger.call([...parts, key[0] === "A" ? `B${key.slice(1)}` : `A${key.slice(1)}`].join("/"))).status).toBe(404); // wrong key
    await expect(api.tryons.get(lookId)).rejects.toMatchObject({ status: 404 }); // not even the brand
  });
  it("gives sellers a shop page and WhatsApp orders", async () => {
    const seller = await new Person().join("seller"), visitor = new Person();
    expect((await seller.call("/api/brand", { json: { name: `E2E NoSite ${run}` } })).status).toBe(400); // needs a way to be reached
    expect((await seller.call("/api/brand", { json: { name: `E2E NoSite ${run}`, whatsapp: "98765 43210" } })).status).toBe(201);
    const [b] = await db.select().from(brands).where(eq(brands.name, `E2E NoSite ${run}`)); expect(b).toMatchObject({ whatsapp: "919876543210", website: null, bonusTryons: 25 }); // a founding brand
    expect(Math.round((b.periodEnd.getTime() - b.periodStart.getTime()) / 864e5)).toBe(30); await db.update(brands).set({ bonusTryons: 0 }).where(eq(brands.id, b.id));
    const fd = new FormData(); fd.set("title", "Handloom Kurta"); fd.set("category", "top"); fd.set("price", "899"); fd.set("photo", new File([new Uint8Array(await pic("#06a"))], "k.jpg", { type: "image/jpeg" }));
    const made = await seller.call("/api/brand/garments", { form: fd }); expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await visitor.call(`/shop/${b.slug}`)).status).toBe(404); // not reviewed yet
    // The seller is told why, on the piece itself, and cannot be charged to feature it.
    const hidden = (await seller.call("/dashboard/clothes")).body as string; expect(hidden).toContain("Waiting for shop approval"); expect(hidden).toContain("Shoppers cannot see your clothes yet"); expect(hidden).not.toContain(">Feature<"); expect(hidden).not.toContain("waiting for your approval");
    // The person who runs the site is told a shop is waiting.
    await db.update(users).set({ isAdmin: true }).where(eq(users.id, b.ownerId)); expect((await seller.call("/dashboard/clothes")).body).toContain("waiting for your approval"); await db.update(users).set({ isAdmin: false }).where(eq(users.id, b.ownerId));
    await db.update(brands).set({ status: "approved" }).where(eq(brands.id, b.id));
    const seen = (await seller.call("/dashboard/clothes")).body as string; expect(seen).toContain("In the wardrobe"); expect(seen).toContain(">Feature<");
    const shop = await visitor.call(`/shop/${b.slug}`); expect(shop.status).toBe(200); expect(shop.body).toContain("Handloom Kurta"); expect(shop.body).not.toContain("9876543210");
    const list = async (q: string) => (await visitor.call(`/api/closet?page=1&${q}`)).body, gone = `${run}nothing`;
    expect(await list(`brand=${b.slug},${gone}&category=top&cap=900`)).toMatchObject({ total: 1, page: 1, pages: 1, pieces: [{ title: "Handloom Kurta", newBrand: true }] });
    expect((await list(`brand=${b.slug}&cap=800`)).total).toBe(0); expect((await list("")).facets.brands[b.slug]).toBe(1); expect((await list("")).pieces.length).toBeLessThanOrEqual(24);
    expect((await visitor.call(`/tryon?view=brand&brand=${b.slug}`)).body).toContain(b.name); expect((await visitor.call("/brands")).body).toContain("founding brand");
    const go = await visitor.call(`/go/${made.body.garment.id}`); expect(go.status).toBe(302);
    const to = new URL(go.headers.get("location")!); expect(to.origin + to.pathname).toBe("https://wa.me/919876543210"); expect(to.searchParams.get("text")).toContain("Handloom Kurta (₹899)");
    // Fees: free in the trial, then ₹5 a press from the wallet, once per shopper per piece per day.
    const wallet = async () => (await db.select().from(brands).where(eq(brands.id, b.id)))[0], gidS = made.body.garment.id as string, act = (json: object) => seller.call("/api/brand/wallet", { json });
    expect((await wallet()).wallet).toBe(0);
    await db.update(brands).set({ billing: "active", periodEnd: new Date(Date.now() + 864e5) }).where(eq(brands.id, b.id));
    const buyer = new Person(); for (let i = 0; i < 2; i++) expect((await buyer.call(`/go/${gidS}`)).status).toBe(302); // the second press is free
    expect((await new Person().call(`/go/${gidS}`)).status).toBe(302);
    expect((await wallet()).wallet).toBe(-1000);
    expect((await act({ action: "tryons" })).body.error.code).toBe("wallet_low");
    expect((await act({ action: "add", amount: 7 })).status).toBe(400);
    expect((await act({ action: "add", amount: 1000 })).body.mode).toBe("mock");
    expect((await act({ action: "tryons" })).status).toBe(200); expect(await wallet()).toMatchObject({ wallet: 100000 - 1000 - 49900, bonusTryons: 50 });
    // Nobody pays to feature a piece that shoppers cannot see.
    await db.update(brands).set({ status: "pending" }).where(eq(brands.id, b.id));
    expect((await act({ action: "feature", garment: gidS })).body.error.code).toBe("not_visible"); expect((await wallet()).wallet).toBe(100000 - 1000 - 49900);
    await db.update(brands).set({ status: "approved" }).where(eq(brands.id, b.id));
    expect((await act({ action: "feature", garment: gidS })).status).toBe(200);
    expect((await visitor.call("/api/closet")).body.pieces[0]).toMatchObject({ id: gidS, featured: true }); // paid spots come first
    expect((await stranger.call("/api/brand/wallet", { json: { action: "feature", garment: gidS } })).status).toBeGreaterThanOrEqual(400);
    // Extra try-ons are used once the plan's own are gone.
    await db.update(brands).set({ plan: "trial", billing: "active" }).where(eq(brands.id, b.id));
    await db.insert(tryons).values(Array.from({ length: 25 }, (_, i) => ({ publicId: `${run}fill${String(i).padStart(2, "0")}`.padEnd(32, "0").slice(0, 32), brandId: b.id, garmentId: 0, source: "api", status: "completed" })));
    const mine = (await stranger.photo()).body.photo.id, extra = await stranger.call("/api/looks", { json: { garment: gidS, photo: mine } }); expect(extra.status, JSON.stringify(extra.body)).toBe(202);
    expect((await wallet()).bonusTryons).toBe(49);
    // A wallet too far below zero switches Buy off, and it comes back when money is added.
    await db.update(brands).set({ wallet: -20000 }).where(eq(brands.id, b.id));
    expect((await new Person().call(`/go/${gidS}`)).status).toBe(404);
    await act({ action: "add", amount: 500 });
    expect((await new Person().call(`/go/${gidS}`)).status).toBe(302);
    expect((await seller.call("/api/brand", { method: "PATCH", json: { whatsapp: "12" } })).status).toBe(400);
    expect((await seller.call("/api/brand", { method: "PATCH", json: { whatsapp: null, about: "Handmade in Jaipur" } })).status).toBe(200);
    expect((await visitor.call(`/go/${made.body.garment.id}`)).status).toBe(404);
  });
  it("wears an outfit, shoes and jewellery in one try-on", async () => {
    const shoes = await api.garments.upsert({ sku: "SHOE/1", title: "Gold Heels", category: "shoes", image: await pic("#cb3") }), ring = await api.garments.upsert({ sku: "JEWEL/1", title: "Jhumka Earrings", category: "jewel", image: await pic("#fd0") });
    const styler = await new Person().join("styler"), photo = (await styler.photo()).body.photo.id, before = (await styler.call("/api/looks")).body.left;
    expect((await styler.call("/api/looks", { json: { garments: [shoes.id, shoes.id], photo } })).body.error.code).toBe("clash");
    expect((await styler.call("/api/looks", { json: { garments: [gid, "nope"], photo } })).status).toBe(404);
    const made = await styler.call("/api/looks", { json: { garments: [ring.id, shoes.id, gid], photo } }); expect(made.status, JSON.stringify(made.body)).toBe(202);
    expect(made.body.left).toBe(before - 1); // three pieces, one try-on
    expect((await styler.done(made.body.look.id)).status).toBe("completed");
    const { looks } = (await styler.call("/api/looks")).body; expect(looks).toHaveLength(1);
    expect(looks[0].items.map((i: { category: string }) => i.category)).toEqual(["full", "shoes", "jewel"]);
    expect((await styler.call("/api/likes")).body.ids.sort()).toEqual([gid, shoes.id, ring.id].sort()); // all three land in the wardrobe
    expect((await styler.call("/api/looks", { json: { garments: [gid, shoes.id, ring.id], photo } })).body.reused).toBe(true);
    expect((await styler.call("/api/looks", { json: { garments: [gid, shoes.id], photo } })).status).toBe(202); // a different set is a new look
    expect((await styler.call("/api/closet?category=shoes")).body.pieces.map((x: { id: string }) => x.id)).toContain(shoes.id);
  });
  it("wears several pieces of jewellery, the way the shopper asks, in one try-on", async () => {
    const add = async (sku: string, title: string, category: "jewel" | "extra") => (await api.garments.upsert({ sku, title, category, image: await pic("#ca4") })).id;
    const ears = await add("M/1", "Gold Jhumka", "jewel"), neck = await add("M/2", "Kundan Choker", "jewel"), wrist = await add("M/3", "Glass Bangles", "jewel"), drape = await add("M/4", "Silk Dupatta", "extra"), bag = await add("M/5", "Potli Bag", "extra"), studs = await add("M/6", "Pearl Studs", "jewel");
    const p = await new Person().join("mirror"), photo = (await p.photo()).body.photo.id, garments = [gid, ears, neck, wrist, drape, bag], left = (await p.call("/api/looks")).body.left;
    expect((await p.call("/api/looks", { json: { garments: [...garments, studs], photo } })).body.error.code).toBe("clash"); // two pairs of earrings
    const made = await p.call("/api/looks", { json: { garments, ways: { [drape]: "left", [bag]: "nonsense" }, photo } }); expect(made.status, JSON.stringify(made.body)).toBe(202); expect(made.body.left).toBe(left - 1);
    expect((await p.done(made.body.look.id)).status).toBe("completed");
    expect((await p.call("/api/looks")).body.looks[0].items).toHaveLength(6);
    expect((await p.call("/api/looks", { json: { garments, ways: { [drape]: "left" }, photo } })).body.reused).toBe(true);
    expect((await p.call("/api/looks", { json: { garments, ways: { [drape]: "right" }, photo } })).status).toBe(202); // worn another way is another picture
    const more = await p.call("/api/looks", { json: { garments: [studs, neck], look: made.body.look.id } }); expect(more.status).toBe(202); await p.done(more.body.look.id); // several pieces added to a finished look
    const items = (await p.call("/api/looks")).body.looks.find((l: { id: string }) => l.id === more.body.look.id).items.map((i: { id: string }) => i.id); expect(items).toContain(studs); expect(items).not.toContain(ears); expect(items).toContain(gid);
  });
  it("counts Buy presses", async () => { const r = await shopper.call(`/go/${gid}`); expect(r.status).toBe(302); expect(r.headers.get("location")).toBe("https://shop.example.com/red"); expect((await db.select().from(clicks).where(eq(clicks.brandId, brandId))).length).toBe(2); });
  it("really deletes", async () => {
    expect((await shopper.call(`/api/looks/${lookId}`, { method: "DELETE" })).status).toBe(200);
    for (const u of [lookUrl, editUrl]) expect((await shopper.call(u)).status).toBe(404); // its edits go too
    expect((await shopper.call("/api/auth/delete", { json: { password: "correct-horse" } })).status).toBe(200);
    expect((await shopper.call("/api/photos")).status).toBe(401);
    expect((await db.select().from(users).where(eq(users.email, mail("shopper")))).length).toBe(0);
  });
});
