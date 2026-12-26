import "server-only";
export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3200").replace(/\/$/, "");
/** API callers are on other sites, so image links need our address in front. */
export function absolute<T extends { image_url: string | null }>(v: T): T;
export function absolute<T extends { image_url: string | null }>(v: T[]): T[];
export function absolute<T extends { image_url: string | null }>(v: T | T[]): T | T[] {
  return Array.isArray(v) ? v.map((x) => absolute(x)) : { ...v, image_url: v.image_url && siteUrl() + v.image_url };
}
