import { randomBytes } from "node:crypto";
import { requireBrand } from "@/lib/auth";
import { describeGarment } from "@/lib/ai";
import { GarmentInput, publicGarment, upsertGarment } from "@/lib/garments";
import { assertSameOrigin, form, HttpError, ok, route, throttle } from "@/lib/http";
import { cleanGarment } from "@/lib/images";

/** Dashboard add. With describe=1 it only suggests a name, type and tags for the photo. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), fd = await form(req), photo = fd.get("photo");
  const file = photo instanceof File && photo.size ? Buffer.from(await photo.arrayBuffer()) : undefined;
  if (fd.get("describe")) {
    throttle(`describe:${b.id}`, 60, 3600);
    if (!file) throw new HttpError(400, "Please choose a photo.");
    return ok({ suggestion: await describeGarment(await cleanGarment(file)) });
  }
  const s = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : undefined; };
  // Small sellers rarely have product codes, so one is made for them.
  const r = GarmentInput.safeParse({ sku: s("sku") ?? `P-${randomBytes(4).toString("hex").toUpperCase()}`, title: s("title"), category: s("category"), price: s("price") ? Number(s("price")) : null, product_url: s("product_url"), tags: s("tags")?.split(",").map((t) => t.trim()).filter(Boolean) ?? [], image_url: s("image_url") });
  if (!r.success) throw new HttpError(400, `${r.error.issues[0].path.join(".").replace("_", " ")}: ${r.error.issues[0].message}`);
  const { garment, created } = await upsertGarment(b, r.data, file);
  return ok({ garment: publicGarment(garment), created }, created ? 201 : 200);
});
