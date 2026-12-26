import "server-only";
import dns from "node:dns";
import https from "node:https";
import net from "node:net";
import sharp from "sharp";
import { HttpError } from "./http";

const MAX = 10 * 1024 * 1024;

const blocked = new net.BlockList();
for (const [a, p] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(a, p, "ipv4");
/** Public internet addresses only. IPv6 is limited to the global range, minus tunnels that can wrap a private IPv4. */
export function isPublicIp(ip: string) {
  if (net.isIPv4(ip)) return !blocked.check(ip, "ipv4");
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002|2001:0{0,4}:)/i.test(ip);
}

/**
 * Downloads an image a brand linked to. The address is checked at connection time, so a link cannot be used to reach
 * this server's own network, even if its DNS answer changes between check and use.
 */
export async function fetchImage(url: string, hops = 3): Promise<Buffer> {
  const bad = (m: string) => new HttpError(400, `image_url: ${m}`, "bad_image");
  let u: URL;
  try { u = new URL(url); } catch { throw bad("not a valid link"); }
  if (u.protocol !== "https:" || (u.port && u.port !== "443") || u.username) throw bad("must be a plain https:// link");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicIp(host)) throw bad("address is not allowed");
  const res = await new Promise<{ next?: string; data?: Buffer }>((resolve, reject) => {
    const req = https.get(u, {
      signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "MahukaaAI-ImageFetcher", Accept: "image/*" },
      lookup: (h, _o, cb) => dns.lookup(h, { all: true }, (err, list) => {
        const okList = (list ?? []).filter((a) => isPublicIp(a.address));
        if (err || !okList.length) return cb(err ?? new Error("address is not allowed"), []);
        cb(null, okList);
      }),
    }, (r) => {
      if (r.statusCode && r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return resolve({ next: new URL(r.headers.location, u).href }); }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error(`the link answered ${r.statusCode}`)); }
      const parts: Buffer[] = []; let n = 0;
      r.on("data", (c: Buffer) => { n += c.length; if (n > MAX) req.destroy(new Error("image is over 10 MB")); else parts.push(c); });
      r.on("end", () => resolve({ data: Buffer.concat(parts) })); r.on("error", reject);
    });
    req.on("error", reject);
  }).catch((e: Error) => { throw bad(e.message.slice(0, 120)); });
  if (res.data) return res.data;
  if (hops <= 0) throw bad("too many redirects");
  return fetchImage(res.next!, hops - 1);
}

async function open(input: Buffer) {
  const fail = () => new HttpError(400, "Please use a JPG, PNG or WebP photo.", "bad_image");
  if (input.length > MAX) throw new HttpError(413, "This photo is too large. Please use one under 10 MB.", "too_large");
  const meta = await sharp(input, { limitInputPixels: 50_000_000 }).metadata().catch(() => { throw fail(); });
  if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw fail();
  if (Math.min(meta.width, meta.height) < 300) throw new HttpError(400, "This photo is too small. Please use one at least 300 pixels wide.", "bad_image");
  return sharp(input, { limitInputPixels: 50_000_000 }).rotate();
}
/** Turns it upright, removes hidden data such as GPS location, and caps its size. */
export const cleanPerson = async (b: Buffer) => (await open(b)).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 88 }).toBuffer();
export const cleanGarment = async (b: Buffer) => (await open(b)).resize({ width: 1000, height: 1400, fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).webp({ quality: 84 }).toBuffer();

/** Checks that need no AI: light and framing. */
export async function quickTips(b: Buffer) {
  const [{ width, height }, { channels }] = await Promise.all([sharp(b).metadata(), sharp(b).stats()]);
  const light = channels.slice(0, 3).reduce((s, c) => s + c.mean, 0) / 3, tips: string[] = [];
  if (light < 60) tips.push("This photo is quite dark. A brighter one will look better.");
  if (width > height) tips.push("A tall, head-to-toe photo shows more of the outfit.");
  return tips;
}
