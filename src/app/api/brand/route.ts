import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { createKey, getBrandOf, requireBrand, requireUser } from "@/lib/auth";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";
import { joinedBrands } from "@/lib/founding";
import { welcome } from "@/lib/plans";
import { DEFAULT_CHART } from "@/lib/size";

const name = z.string().trim().min(2, "Please enter your brand name.").max(80);
const website = z.url({ protocol: /^https?$/, error: "Please enter a full web address, starting with https://" }).max(255);
const whatsapp = z.string().trim().regex(/^\+?[0-9 ()-]{8,22}$/, "Enter your WhatsApp number with digits only, like 98765 43210.").transform((v) => v.replace(/\D/g, "")).transform((v) => (v.length === 10 ? `91${v}` : v)).refine((v) => v.length >= 11 && v.length <= 15, "Please include the country code, like 91 98765 43210.");
const about = z.string().trim().max(200);
const domain = z.string().trim().toLowerCase().regex(/^(localhost|([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})$/, "Enter a domain like shop.example.com, without https://");
const inch = z.number().min(15).max(90);

export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  const d = await body(req, z.object({ name, website: website.nullish(), whatsapp: whatsapp.nullish() }));
  if (!d.website && !d.whatsapp) throw new HttpError(400, "Add your website, or a WhatsApp number where shoppers can order.", "invalid");
  if (await getBrandOf(u.id)) throw new HttpError(409, "You already have a brand.");
  const base = d.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  const taken = (await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, base))).length;
  const now = new Date(), gift = welcome(await joinedBrands()), host = d.website ? new URL(d.website).hostname : "";
  await db.insert(brands).values({ ownerId: u.id, name: d.name, slug: taken ? `${base}-${u.id}` : base, website: d.website || null, whatsapp: d.whatsapp || null, domains: domain.safeParse(host).success ? [host] : [], sizeChart: DEFAULT_CHART, periodStart: now, bonusTryons: gift.bonus, periodEnd: new Date(now.getTime() + gift.days * 86_400_000) });
  await createKey((await getBrandOf(u.id))!.id, "public");
  return ok({ ok: true }, 201);
});

export const PATCH = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand();
  const d = await body(req, z.object({
    name, website: website.nullable(), whatsapp: whatsapp.nullable(), about: about.nullable(), inWardrobe: z.boolean(), domains: z.array(domain).max(10),
    sizeChart: z.array(z.object({ size: z.string().trim().min(1).max(10), bust: inch, waist: inch, hip: inch })).max(15),
  }).partial());
  if (Object.keys(d).length) await db.update(brands).set(d).where(eq(brands.id, b.id));
  return ok({ ok: true });
});
