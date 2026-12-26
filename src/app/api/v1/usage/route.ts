import { requireApiBrand } from "@/lib/auth";
import { countGarments } from "@/lib/garments";
import { ok, route } from "@/lib/http";
import { isLive, planOf, quotaStart } from "@/lib/plans";
import { usedBy } from "@/lib/tryon";

export const GET = route(async (req: Request) => {
  const b = await requireApiBrand(req), p = planOf(b);
  return ok({ plan: b.plan, active: isLive(b), period_start: quotaStart(b).toISOString(), tryons: { used: await usedBy(b), limit: p.tryons }, clothes: { used: await countGarments(b.id), limit: p.clothes } });
});
