import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { garments, tryons } from "@/db/schema";
import { allowEdit, editLook } from "@/lib/ai";
import { assertSameOrigin, body, clientIp, HttpError, ok, route, throttle } from "@/lib/http";
import { AREAS, Design, PLAIN, Strokes } from "@/lib/layers";
import { read } from "@/lib/storage";
import { ownLook, publicTryon, shopperLimit, startTryon, usedToday } from "@/lib/tryon";

export const maxDuration = 180;
type Ctx = { params: Promise<{ id: string }> };
const mine = async (ctx: Ctx) => {
  const t = await ownLook((await ctx.params).id);
  if (t.status !== "completed" || !t.result || t.source === "edit") throw new HttpError(404, "Not found", "not_found");
  return t;
};
const editsOf = (id: number) => db.select().from(tryons).where(and(eq(tryons.baseId, id), eq(tryons.source, "edit"), eq(tryons.status, "completed"))).orderBy(desc(tryons.id));

/** Everything the editor needs to open a look: its layers and the pictures they use. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const t = await mine(ctx);
  return ok({ design: t.layers ?? PLAIN, edits: (await editsOf(t.id)).map((e) => ({ id: e.publicId, image_url: publicTryon(e).image_url })) });
});

const Edit = z.object({ prompt: z.string().trim().min(2, "Tell us what to change.").max(200), area: z.enum(AREAS), strokes: Strokes.optional(), on: z.string().max(32).optional() })
  .refine((d) => d.area !== "brush" || !!d.strokes?.length, "Paint the part you want to change first.");
/** Makes one AI edit. It costs the same as a try-on, so it counts as one. */
export const POST = route(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const look = await mine(ctx), userId = look.userId!;
  throttle(`look:${userId}`, 8, 60);
  const d = await body(req, Edit);
  // A change to the whole picture can be edited further, so the next edit starts from it.
  const from = d.on ? (await editsOf(look.id)).find((e) => e.publicId === d.on) : look;
  if (!from?.result) throw new HttpError(404, "Not found", "not_found");
  if ((await usedToday({ userId })) >= shopperLimit()) throw new HttpError(429, `You have used all ${shopperLimit()} try-ons for today. They refill tomorrow.`, "daily_limit");
  if (!(await allowEdit(d.prompt))) throw new HttpError(422, "We cannot make that change. Try the background, colours, accessories or hair.", "edit_refused");
  const [garment] = await db.select().from(garments).where(eq(garments.id, look.garmentId));
  const picture = await read("private", from.result);
  const t = await startTryon({ garment, source: "edit", userId, photoId: look.photoId ?? undefined, baseId: look.id, ip: await clientIp(), make: () => editLook(picture, d.prompt, d.area, d.strokes) });
  return ok({ look: publicTryon(t), left: Math.max(0, shopperLimit() - await usedToday({ userId })) }, 202);
});

export const PUT = route(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const t = await mine(ctx), layers = await body(req, Design);
  await db.update(tryons).set({ layers }).where(eq(tryons.id, t.id));
  return ok({ ok: true });
});
