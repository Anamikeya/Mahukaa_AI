import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { planChange, validHmac } from "@/lib/billing";
import { mixBrands, searchClothes } from "@/lib/closet";
import { parseCsv } from "@/lib/csv";
import { cleanPerson, fetchImage, isPublicIp } from "@/lib/images";
import { safeNext } from "@/lib/next";
import { judge, tryonPrompt, trimTo } from "@/lib/ai";
import { outfit } from "@/lib/kinds";
import { canSell, creditProfit, CREDITS, FEES, isLive, nextMonth, PAID, PLANS, profit, quotaStart } from "@/lib/plans";
import { poseHint, type Point } from "@/lib/pose";
import { DEFAULT_CHART, suggestSize } from "@/lib/size";
import { checkSigned, isFileName, signedUrl } from "@/lib/storage";
import sharp from "sharp";

describe("size suggestion", () => {
  const size = (b: object, c = "full") => suggestSize(b, DEFAULT_CHART, c)?.size ?? null;
  it("matches a chart row exactly", () => expect(suggestSize({ bust: 36, waist: 30, hip: 39 }, DEFAULT_CHART, "full")).toMatchObject({ size: "M", exact: true }));
  it("goes up rather than too tight", () => expect(size({ bust: 37.2, waist: 31.2, hip: 40.2 })).toBe("L"));
  it("ignores hips for tops and bust for bottoms", () => { expect(size({ bust: 34, waist: 28, hip: 45 }, "top")).toBe("S"); expect(size({ bust: 45, waist: 28, hip: 37 }, "bottom")).toBe("S"); });
  it("does not invent a size", () => { expect(size({ bust: 60, waist: 55, hip: 62 })).toBeNull(); expect(size({})).toBeNull(); expect(suggestSize(null, DEFAULT_CHART, "full")).toBeNull(); expect(suggestSize({ bust: 36 }, [], "full")).toBeNull(); });
});

describe("plans", () => {
  const now = new Date("2026-12-26T00:00:00Z"), day = 86_400_000, at = (d: number) => new Date(now.getTime() + d * day);
  const b = (o: object) => ({ status: "approved", plan: "starter", billing: "active", periodStart: at(-10), periodEnd: at(20), ...o });
  it("knows when a brand may use try-on", () => {
    expect(isLive(b({}), now)).toBe(true);
    expect(isLive(b({ billing: "trial", periodEnd: at(-1) }), now)).toBe(false);
    expect(isLive(b({ billing: "past_due", periodEnd: at(-2) }), now)).toBe(true);
    expect(isLive(b({ billing: "past_due", periodEnd: at(-4) }), now)).toBe(false);
    expect(isLive(b({ billing: "cancelled", periodEnd: at(-1) }), now)).toBe(false);
    expect(isLive(b({ billing: "house", periodEnd: at(-900) }), now)).toBe(true);
    expect(isLive(b({ status: "suspended", billing: "house" }), now)).toBe(false);
  });
  it("leaves at least 50% profit when every try-on is used", () => { for (const id of PAID) expect(profit(PLANS[id])).toBeGreaterThanOrEqual(0.5); });
  it("leaves at least 50% profit on extra try-ons", () => expect(profit({ price: FEES.pack.price, tryons: FEES.pack.tryons })).toBeGreaterThanOrEqual(0.5));
  it("leaves about 17% profit on shoppers' try-ons, which cost less than sellers'", () => { for (const c of CREDITS) { expect(creditProfit(c)).toBeGreaterThanOrEqual(0.17); expect(creditProfit(c)).toBeLessThan(0.2); expect(c.price / c.tryons).toBeLessThan(FEES.pack.price / FEES.pack.tryons); } });
  it("adds a paid month to the end of the same plan, and starts another plan now", () => {
    const m = b({ billing: "month", periodEnd: at(5) });
    expect(nextMonth(m, "starter", now)).toEqual({ periodStart: now, periodEnd: at(35) }); expect(nextMonth(m, "growth", now).periodEnd).toEqual(at(30));
    expect(nextMonth(b({ billing: "month", periodEnd: at(-9) }), "starter", now).periodEnd).toEqual(at(30)); expect(isLive(b({ billing: "month", periodEnd: at(-1) }), now)).toBe(false);
  });
  it("switches Buy off only when a paying seller's wallet is too far below zero", () => {
    expect(canSell({ billing: "active", wallet: 0 })).toBe(true); expect(canSell({ billing: "active", wallet: -19999 })).toBe(true);
    expect(canSell({ billing: "active", wallet: -20000 })).toBe(false); expect(canSell({ billing: "trial", wallet: -20000 })).toBe(true);
  });
  it("tells the image model what to wear, what to keep and what went wrong last time", () => {
    const top = tryonPrompt([{ category: "top", brief: "Pieces: kurta" }], { layered: true, fix: ["The colours did not match."] });
    expect(top).toContain("Replace only the customer's upper-body clothing"); expect(top).toContain("Pieces: kurta"); expect(top).toContain("earlier step"); expect(top).toContain("- The colours did not match.");
    const plain = tryonPrompt([{ category: "full" }]); expect(plain).toContain("complete outfit"); expect(plain).not.toContain("earlier attempt"); expect(plain).not.toContain("earlier step");
    const look = tryonPrompt([{ category: "full" }, { category: "shoes", brief: "Pieces: gold heels" }, { category: "jewel" }]);
    expect(look).toContain("the 3 product photos together"); expect(look).toContain("Product photo 2 (shoes): Put the shoes from this product photo"); expect(look).toContain("Pieces: gold heels"); expect(look).toContain("Product photo 3 (jewellery)");
    expect(tryonPrompt([{ category: "shoes" }])).toContain("- All of the customer's clothing.");
  });
  it("lets one look hold one piece of each kind", () => {
    const k = (...c: string[]) => outfit(c.map((category) => ({ category })))?.map((i) => i.category) ?? null;
    expect(k("jewel", "shoes", "full")).toEqual(["full", "shoes", "jewel"]); expect(k("bottom", "top", "extra")).toEqual(["top", "bottom", "extra"]); expect(k("shoes")).toEqual(["shoes"]);
    expect(k("full", "top")).toBeNull(); expect(k("shoes", "shoes")).toBeNull(); expect(k()).toBeNull();
  });
  it("retries a try-on only for serious faults, and never shows an unclothed one", () => {
    const good = { same_person: true, wearing_the_product: true, colours_match: true, exactly_one_person: true, body_looks_natural: true, fully_clothed: true, same_framing: true, problems: [] };
    expect(judge(null)).toMatchObject({ ok: true, unsafe: false }); expect(judge(good)).toMatchObject({ ok: true, score: 17, fix: [] });
    expect(judge({ ...good, colours_match: false, same_framing: false })).toMatchObject({ ok: true, score: 15 }); // not worth paying for a second picture
    const face = judge({ ...good, same_person: false, problems: ["Face looks like the model <b>"] }); expect(face.ok).toBe(false); expect(face.fix).toHaveLength(2); expect(face.fix[1]).not.toContain("<");
    expect(judge({ ...good, fully_clothed: false })).toMatchObject({ ok: false, unsafe: true });
  });
  it("trims a result to the shape of the photo it came from", () => { expect(trimTo(768, 1024, 0.7)).toEqual({ width: 717, height: 1024 }); expect(trimTo(1024, 1024, 0.8)).toEqual({ width: 819, height: 1024 }); expect(trimTo(600, 1000, 0.75)).toEqual({ width: 600, height: 800 }); });
  it("resets house quotas each month", () => expect(quotaStart(b({ billing: "house" }), now).toISOString()).toBe("2026-12-01T00:00:00.000Z"));
});

describe("camera coach", () => {
  const body = (o: Record<number, Point> = {}, dx = 0) => { const p: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 })); const set = { 0: { x: 0.5, y: 0.12 }, 11: { x: 0.62, y: 0.25 }, 12: { x: 0.38, y: 0.25 }, 15: { x: 0.68, y: 0.55 }, 16: { x: 0.32, y: 0.55 }, 23: { x: 0.56, y: 0.52 }, 24: { x: 0.44, y: 0.52 }, 27: { x: 0.55, y: 0.92 }, 28: { x: 0.45, y: 0.92 }, ...o }; for (const [i, v] of Object.entries(set)) p[Number(i)] = { ...v, x: v.x + dx }; return p; };
  const says = (p?: Point[], light?: number) => poseHint(p, 0.75, light).text;
  it("accepts a clear standing pose", () => expect(poseHint(body(), 0.75).ready).toBe(true));
  it("says one thing to change", () => {
    expect(says()).toMatch(/Step into/); expect(says(body(), 20)).toMatch(/light/);
    expect(says(body({ 27: { x: 0.55, y: 1.1 } }))).toMatch(/Step back/); expect(says(body({ 27: { x: 0.55, y: 0.6 }, 28: { x: 0.45, y: 0.6 } }))).toMatch(/closer/);
    expect(says(body({}, 0.2))).toMatch(/your right/); expect(says(body({}, -0.2))).toMatch(/your left/);
    expect(says(body({ 11: { x: 0.52, y: 0.25 }, 12: { x: 0.48, y: 0.25 } }))).toMatch(/face the camera/); expect(says(body({ 15: { x: 0.5, y: 0.33 } }))).toMatch(/arms/);
  });
});

describe("razorpay", () => {
  const ids = { starter: "plan_s", growth: "plan_g", scale: undefined }, brand = { id: 7, subscriptionId: "sub_new" };
  const sub = (o: object) => ({ id: "sub_new", plan_id: "plan_g", status: "active", current_start: 1_800_000_000, current_end: 1_802_592_000, notes: { brand_id: "7" }, ...o });
  it("turns on the paid plan for the paid period", () => expect(planChange(brand, sub({}), ids)).toMatchObject({ plan: "growth", billing: "active", periodEnd: new Date(1_802_592_000_000) }));
  it("ignores other brands, unknown plans and old subscriptions ending", () => {
    expect(planChange(brand, sub({ notes: { brand_id: "8" } }), ids)).toBeNull();
    expect(planChange(brand, sub({ plan_id: "plan_x" }), ids)).toBeNull();
    expect(planChange(brand, sub({ id: "sub_old", status: "cancelled" }), ids)).toBeNull();
    expect(planChange(brand, sub({ status: "created" }), ids)).toBeNull();
  });
  it("marks failed and cancelled plans", () => { expect(planChange(brand, sub({ status: "halted" }), ids)).toEqual({ billing: "past_due" }); expect(planChange(brand, sub({ status: "cancelled" }), ids)).toEqual({ billing: "cancelled" }); });
  it("checks signatures", () => { const s = createHmac("sha256", "k").update("a|b").digest("hex"); expect(validHmac("a|b", s, "k")).toBe(true); expect(validHmac("a|c", s, "k")).toBe(false); expect(validHmac("a|b", s, undefined)).toBe(false); expect(validHmac("a|b", "", "k")).toBe(false); });
});

describe("closet", () => {
  const row = (id: number, brand: number, title: string, price: number | null = null, tags = "") => ({ g: { id, title, tags, price, category: "full" }, b: { id: brand, name: `Brand${brand}` } });
  it("takes turns between brands", () => expect(mixBrands([row(1, 2, "a"), row(2, 1, "b"), row(3, 1, "c"), row(4, 1, "d")]).map((r) => r.g.id)).toEqual([4, 1, 3, 2]));
  it("understands words and a budget", () => {
    const all = [row(1, 1, "Red Anarkali", 249900, "wedding"), row(2, 1, "Red Kurta", 99900), row(3, 1, "Blue Gown", 500000, "wedding")];
    expect(searchClothes(all, "red under ₹1,500").map((r) => r.g.id)).toEqual([2]);
    expect(searchClothes(all, "something for a wedding below 3k").map((r) => r.g.id)).toEqual([1]);
    expect(searchClothes(all, "green")).toEqual([]);
  });
});

describe("safety", () => {
  it("blocks private addresses", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "172.20.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"]) expect(isPublicIp(ip), ip).toBe(false);
    for (const ip of ["8.8.8.8", "2606:4700::1111"]) expect(isPublicIp(ip), ip).toBe(true);
    for (const u of ["http://example.com/a.jpg", "https://127.0.0.1/a.jpg", "https://[::1]/a.jpg", "https://localhost/a.jpg", "https://2130706433/a.jpg", "https://a:b@example.com/a.jpg", "https://example.com:8443/a.jpg", "file:///etc/passwd"]) await expect(fetchImage(u), u).rejects.toThrow("image_url");
  });
  it("signs private links", () => {
    const name = "abcdef0123456789-photo.jpg", [exp, sig] = signedUrl(name).split("/").slice(-2);
    expect(signedUrl(name)).not.toContain("?"); // some hosts drop it on picture addresses
    expect(checkSigned(name, exp, sig)).toBe(true);
    expect(checkSigned("other0123456789-photo.jpg", exp, sig)).toBe(false);
    expect(checkSigned(name, String(Number(exp) + 1), sig)).toBe(false);
    expect(checkSigned(name, "1", sig)).toBe(false);
  });
  it("refuses odd file names and outside redirects", () => {
    for (const n of ["../../.env", "a/b.jpg", "..jpg", "photo.jpg.exe"]) expect(isFileName(n)).toBe(false);
    for (const n of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", undefined]) expect(safeNext(n)).toBe("/tryon");
    expect(safeNext("/dashboard/start")).toBe("/dashboard/start");
  });
  it("strips location data and refuses non-photos", async () => {
    const withExif = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#888" } }).withExif({ IFD0: { Copyright: "secret" } }).jpeg().toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    expect((await sharp(await cleanPerson(withExif)).metadata()).exif).toBeUndefined();
    await expect(cleanPerson(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='500' height='500'/>"))).rejects.toThrow("JPG");
    await expect(cleanPerson(Buffer.from("hello"))).rejects.toThrow("JPG");
  });
  it("reads CSV files with quotes", () => expect(parseCsv('\uFEFFSKU,Title,Image URL\r\nA1,"Red, ""long"" kurta",https://x\r\n\r\n')).toEqual([{ sku: "A1", title: 'Red, "long" kurta', image_url: "https://x" }]));
});
