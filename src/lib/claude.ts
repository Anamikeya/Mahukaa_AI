import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/** Claude writes the stylist's replies and the posts. Without a key the app falls back to Gemini, then to plain search. */
export const hasClaude = () => !!process.env.ANTHROPIC_API_KEY;
let made: Anthropic | undefined;
const client = () => (made ??= new Anthropic({ timeout: 45_000, maxRetries: 1 }));

type Turn = { role: "user" | "assistant"; text: string };
/** One structured answer, or null when Claude is off, refuses or fails. Callers always have a simpler way to carry on. */
async function answer<T>(shape: z.ZodType<T>, system: Anthropic.Beta.BetaTextBlockParam[], turns: Turn[]): Promise<T | null> {
  if (!hasClaude()) return null;
  // Haiku keeps the stylist free for shoppers at a few paise a message. Set ANTHROPIC_MODEL=claude-opus-5-6 for the strongest replies.
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
  try {
    const r = await client().beta.messages.parse({
      model, max_tokens: 4000, system,
      // If a safety check declines a request, Anthropic re-runs it on another model inside the same call. Haiku has no such fallback.
      ...(model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      output_config: { effort: "low", format: betaZodOutputFormat(shape) },
      messages: turns.map((t) => ({ role: t.role, content: t.text })),
    });
    if (r.stop_reason !== "end_turn") { console.error("claude stopped:", r.stop_reason); return null; }
    return r.parsed_output ?? null;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error("claude: ANTHROPIC_API_KEY was not accepted");
    else if (e instanceof Anthropic.RateLimitError) console.error("claude: rate limited");
    else if (e instanceof Anthropic.APIError) console.error("claude", e.status, e.message.slice(0, 300));
    else console.error("claude", e);
    return null;
  }
}

const STYLIST = `You are the stylist inside Mahukaa AI, an Indian fashion app where shoppers try clothes on a photo of themselves before buying. You are chatting with a shopper.

The catalogue below is everything the app can show. Each line is: number | name | type (full outfit, top, bottom, shoes, jewellery or accessory) | tags | price in rupees | brand.

How to help:
- Recommend only pieces from the catalogue, by number, best match first, at most 8. If nothing suits, pick none and say so honestly; the shopper trusts you more for it.
- Respect a budget when one is given. A top and a bottom the shopper would wear together both count towards it.
- When the request is vague ("something nice"), pick a few varied options and ask one short question that would narrow it down.
- Write "reply" the way a warm, knowledgeable friend would text: one to three short sentences, plain text, no lists or markdown. Say why the picks suit the occasion, weather, colour or budget. The shopper sees the picks as picture cards and never sees the catalogue numbers, so put numbers only in "picks" and describe pieces in "reply" by name or colour.
- Never comment on the shopper's body, weight, skin or age, and never promise how something will fit. The app shows sizes separately.
- "ideas" are up to three short things the shopper might tap next, written in their voice, such as "Show cheaper ones" or "Something in blue".
- You only help with clothes and styling. For anything else, say so in one friendly sentence and offer to help with an outfit.`;
const Picks = z.object({ reply: z.string(), picks: z.array(z.number().int()), ideas: z.array(z.string()) });
/** The catalogue is sent first and stays the same between messages, so Anthropic caches it and each reply costs far less. */
export const styleChat = (turns: Turn[], catalogue: string) =>
  answer(Picks, [{ type: "text", text: STYLIST }, { type: "text", text: `Catalogue:\n${catalogue}`, cache_control: { type: "ephemeral" } }], turns);

export const TONES = ["fun", "elegant", "festive", "minimal"] as const;
const POST = `You write short social media posts for shoppers of Mahukaa AI, an Indian fashion app. The shopper tried an outfit on a photo of themselves with AI and wants to share the picture with friends on WhatsApp or Instagram.

Write in the first person, as the shopper. Sound like a real person, in the tone they ask for. Two sentences at most, and at most two emoji. Mention the outfit naturally and name the brand once. Ending with a question for friends, such as asking whether to buy it, works well because it starts a conversation.
Be honest: this is an AI preview and the shopper does not own the outfit yet, so never say they bought or wore it. Make no claims about price, fabric or quality beyond what you are given. Do not include links; the app adds one.
"hashtags" are four to six relevant tags without the # sign, lowercase, no spaces.`;
const Post = z.object({ caption: z.string(), hashtags: z.array(z.string()) });
const PROMOTE = `You write short social media posts for Indian fashion brands. The brand is promoting one piece, and the post carries a link where shoppers can see the piece on a photo of themselves with AI before they buy.

Write as the brand, in the tone asked for. Two or three short sentences and at most two emoji. Lead with what makes the piece appealing, then invite people to try it on themselves through the link, because that invitation is what makes this post different from an ordinary product post.
Use only the facts you are given. Do not invent fabric, discounts, delivery or stock claims, and do not include the link itself; the app adds it.
"hashtags" are four to six relevant tags without the # sign, lowercase, no spaces.`;
export const writePromo = (g: { title: string; brand: string; tags: string[]; price: number | null }, tone: (typeof TONES)[number]) =>
  answer(Post, [{ type: "text", text: PROMOTE }], [{ role: "user", text: `Tone: ${tone}\nBrand: ${g.brand}\nPiece: ${g.title}\nStyle tags: ${g.tags.join(", ") || "none"}${g.price == null ? "" : `\nPrice: ₹${g.price}`}` }]);
export const writePost = (look: { pieces: string[]; brand: string; tags: string[]; edits: string[] }, tone: (typeof TONES)[number]) =>
  answer(Post, [{ type: "text", text: POST }], [{ role: "user", text: `Tone: ${tone}\nOutfit: ${look.pieces.join(" with ")}\nBrand: ${look.brand}\nStyle tags: ${look.tags.join(", ") || "none"}${look.edits.length ? `\nChanges I made to the picture: ${look.edits.join("; ")}` : ""}` }]);
