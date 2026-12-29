import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = () => path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? "./storage");
type Area = "garments" | "private";
const NAME = /^[a-z0-9-]{8,50}\.(jpg|webp)$/;
const at = (area: Area, name: string) => {
  if (!NAME.test(name)) throw new Error("Bad file name");
  return path.join(root(), area, name);
};
export const isFileName = (s: string) => NAME.test(s);
export async function save(area: Area, name: string, data: Buffer) {
  const f = at(area, name);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, data);
  return name;
}
export const read = (area: Area, name: string) => fs.readFile(at(area, name));
export async function remove(area: Area, ...names: (string | null | undefined)[]) {
  await Promise.all(names.map((n) => n && fs.rm(at(area, n), { force: true })));
}

const HOUR = 3_600_000;
const mac = (name: string, exp: number) => createHmac("sha256", process.env.AUTH_SECRET!).update(`file:${name}:${exp}`).digest("base64url");
/** Photos and looks are only reachable through links like this, which stop working after one to two hours. */
export function signedUrl(name: string) {
  const exp = (Math.floor(Date.now() / HOUR) + 2) * HOUR; // steady within the hour, so browsers can cache
  // The key is part of the path: Hostinger drops everything after "?" on addresses that end in .jpg.
  return `/api/files/${name}/${exp}/${mac(name, exp)}`;
}
export function checkSigned(name: string, e: string | null, s: string | null) {
  const exp = Number(e);
  if (!s || !Number.isInteger(exp) || exp < Date.now()) return false;
  const a = Buffer.from(mac(name, exp)), b = Buffer.from(s);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const garmentUrl = (name: string) => `/media/${name}`;
