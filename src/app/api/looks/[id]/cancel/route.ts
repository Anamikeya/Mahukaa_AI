import { assertSameOrigin, ok, route } from "@/lib/http";
import { cancelTryon, ownLook } from "@/lib/tryon";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  await cancelTryon(await ownLook((await ctx.params).id));
  return ok({ ok: true });
});
