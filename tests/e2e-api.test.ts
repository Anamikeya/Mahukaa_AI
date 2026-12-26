import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Mahukaa } from "../sdk/src/index";
import { BASE, cleanUp, makeBrand, Person, pic, run } from "./helpers";

const rival = new Person(), stranger = new Person();
let owner: Person, api: Mahukaa, pk = "", gid = "";
beforeAll(async () => {
  const [b] = await Promise.all([makeBrand(), rival.join("rival")]); ({ owner, api, pk, gid } = b);
  expect((await rival.call("/api/brand", { json: { name: `Rival ${run}`, website: "https://rival.example.com" } })).status).toBe(201);
});
afterAll(cleanUp);

describe("brand clothes", () => {
  it("updates instead of duplicating, and keeps brands apart", async () => {
    const g = await api.garments.upsert({ sku: "RED/01", title: "Test Anarkali 2" });
    expect(g.id).toBe(gid); expect(g.title).toBe("Test Anarkali 2"); expect((await api.garments.list()).total).toBe(1);
    expect((await api.garments.get("RED/01")).id).toBe(gid);
    expect((await rival.call(`/api/brand/garments/${gid}`, { method: "DELETE" })).status).toBe(404);
  });
  it("explains bad input", async () => {
    await expect(api.garments.upsert({ sku: "NOPIC", title: "No photo" })).rejects.toMatchObject({ status: 400 });
    await expect(api.garments.upsert({ sku: "SSRF", title: "Bad link", image_url: "https://169.254.169.254/latest" })).rejects.toMatchObject({ code: "bad_image" });
    await expect(new Mahukaa({ apiKey: "mk_sk_wrong", baseUrl: BASE }).usage()).rejects.toMatchObject({ status: 401 });
    await expect(new Mahukaa({ apiKey: `mk_sk_${pk.slice(6)}`, baseUrl: BASE }).usage()).rejects.toMatchObject({ status: 401 });
  });
});

describe("API and pop-up", () => {
  it("makes a look through the SDK", async () => {
    const t = await api.tryons.run({ garment: "RED/01", personImage: await pic("#abc"), consent: true });
    expect((await fetch(t.image_url)).headers.get("content-type")).toBe("image/jpeg");
    await api.tryons.delete(t.id); expect((await fetch(t.image_url)).status).toBe(404);
    await expect(api.tryons.create({ garment: "RED/01", personImage: await pic("#abc"), consent: false as true })).rejects.toMatchObject({ status: 400 });
  });
  it("opens only on the brand's own sites", async () => {
    const csp = async (path: string) => (await stranger.call(path)).headers.get("content-security-policy");
    expect(await csp(`/embed?key=${pk}`)).toBe("frame-ancestors 'self' https://shop.example.com https://www.shop.example.com");
    expect(await csp("/embed?key=mk_pk_nope")).toBe("frame-ancestors 'self'"); expect(await csp("/tryon")).toBe("frame-ancestors 'self'");
    expect((await owner.call("/api/brand", { method: "PATCH", json: { domains: ["x.com; script-src *"] } })).status).toBe(400);
  });
  it("lets a guest try on without an account", async () => {
    const guest = new Person(), s = await guest.call("/api/widget/session", { json: { key: pk, sku: "RED/01" } }); expect(s.status).toBe(200);
    const send = async (consent: string) => { const fd = new FormData(); fd.set("photo", new File([new Uint8Array(await pic("#cba"))], "a.jpg", { type: "image/jpeg" })); fd.set("garment", s.body.garment.id); fd.set("consent", consent); return guest.call("/api/widget/tryons", { form: fd, headers: { Authorization: `Bearer ${s.body.token}` } }); };
    expect((await send("no")).status).toBe(400);
    const t = await send("yes"); expect(t.status, JSON.stringify(t.body)).toBe(202);
    const other = await new Person().call("/api/widget/session", { json: { key: pk, sku: "RED/01" } });
    expect((await guest.call(`/api/widget/tryons/${t.body.id}`, { headers: { Authorization: `Bearer ${other.body.token}` } })).status).toBe(404);
    expect((await guest.call(`/api/widget/tryons/${t.body.id}`, { headers: { Authorization: `Bearer ${s.body.token}` } })).status).toBe(200);
  });
});
