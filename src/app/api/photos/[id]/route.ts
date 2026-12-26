import { requireUser } from "@/lib/auth";
import { assertSameOrigin, HttpError, ok, route } from "@/lib/http";
import { erasePhotos } from "@/lib/tryon";

export const DELETE = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  if (!(await erasePhotos((await requireUser()).id, (await ctx.params).id))) throw new HttpError(404, "Not found", "not_found");
  return ok({ ok: true });
});
