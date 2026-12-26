import { requireApiBrand } from "@/lib/auth";
import { countGarments, GarmentInput, listGarments, publicGarment, upsertGarment } from "@/lib/garments";
import { absolute } from "@/lib/site";
import { body, ok, route, throttle } from "@/lib/http";

export const GET = route(async (req: Request) => {
  const b = await requireApiBrand(req), s = new URL(req.url).searchParams;
  const int = (k: string, d: number, max: number) => Math.min(max, Math.max(0, Math.floor(Number(s.get(k) ?? d)) || 0));
  const limit = int("limit", 50, 100) || 50, offset = int("offset", 0, 1e6);
  return ok({ data: absolute((await listGarments(b.id, limit, offset)).map(publicGarment)), total: await countGarments(b.id) });
});
export const POST = route(async (req: Request) => {
  const b = await requireApiBrand(req);
  throttle(`v1g:${b.id}`, 300, 60);
  const { garment, created } = await upsertGarment(b, await body(req, GarmentInput, 14_500_000));
  return ok(absolute(publicGarment(garment)), created ? 201 : 200);
});
