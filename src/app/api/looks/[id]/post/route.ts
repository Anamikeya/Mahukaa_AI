import { z } from "zod";
import { TONES, writePost } from "@/lib/claude";
import { assertSameOrigin, body, HttpError, ok, route, throttle } from "@/lib/http";
import { ownLook, wornIn } from "@/lib/tryon";

export const maxDuration = 60;
/** Writes a caption for sharing a look. Only the clothes' names and the shopper's edit notes are sent to the AI, never the picture. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const t = await ownLook((await ctx.params).id), { tone } = await body(req, z.object({ tone: z.enum(TONES) }));
  if (t.status !== "completed" || t.source === "edit") throw new HttpError(404, "Not found", "not_found");
  throttle(`post:${t.userId}`, 10, 600);
  const worn = await wornIn(t), first = worn[0];
  const edits = (t.layers?.layers ?? []).flatMap((l) => (l.kind === "ai" && l.on ? [l.name] : []));
  const made = await writePost({ pieces: worn.map((w) => w.g.title), brand: first.b.name, tags: first.g.tags ? first.g.tags.split(",").slice(0, 6) : [], edits }, tone);
  // Without the AI the shopper still gets something sensible to edit.
  const post = made ?? { caption: `Trying on the ${first.g.title} from ${first.b.name}. Should I get it?`, hashtags: ["ootd", "virtualtryon", "indianwear"] };
  return ok({ caption: post.caption.slice(0, 500), hashtags: post.hashtags.slice(0, 6).map((h) => h.replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase()).filter(Boolean), ai: !!made });
});
