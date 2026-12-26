import { z } from "zod";
import { getUser } from "@/lib/auth";
import { featuredFirst, mixBrands, piece } from "@/lib/closet";
import { assertSameOrigin, body, clientIp, ok, route, throttle } from "@/lib/http";
import { style } from "@/lib/stylist";
import { publicClothes } from "@/lib/tryon";

export const maxDuration = 60;
const Chat = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(600) })).min(1).max(16).refine((m) => m.at(-1)!.role === "user", "The last message must be yours.") });
/** A conversation with the stylist. The browser sends the chat so far; nothing is stored. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const ip = await clientIp();
  throttle(`ask:${ip}`, 15, 600); throttle(`askday:${ip}`, 80, 86_400);
  const [{ messages }, u] = await Promise.all([body(req, Chat), getUser()]);
  // The first message must be the shopper's, which is what the AI expects.
  const turns = messages.slice(messages.findIndex((m) => m.role === "user"));
  const r = await style(turns, mixBrands(await publicClothes()));
  return ok({ reply: r.reply, pieces: featuredFirst(r.rows).map((x) => piece(x, u?.measurements)), ideas: r.ideas });
});
