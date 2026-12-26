import { z } from "zod";
import { requireApiBrand } from "@/lib/auth";
import { findGarment } from "@/lib/garments";
import { body, HttpError, ok, route, throttle } from "@/lib/http";
import { cleanPerson } from "@/lib/images";
import { absolute } from "@/lib/site";
import { publicTryon, startTryon } from "@/lib/tryon";

export const maxDuration = 180;
const Input = z.object({
  garment: z.string().max(100), person_image_base64: z.string().min(100).max(14_000_000),
  /** The brand confirms that the shopper agreed and is an adult. */
  consent: z.literal(true, "must be true: the shopper is 18 or older and agreed to their photo being processed"),
});
export const POST = route(async (req: Request) => {
  const b = await requireApiBrand(req);
  throttle(`v1t:${b.id}`, 60, 60);
  const d = await body(req, Input, 14_500_000), garment = await findGarment(b.id, d.garment);
  if (!garment || garment.status !== "active") throw new HttpError(404, "No active clothes with this id or SKU.", "not_found");
  const person = await cleanPerson(Buffer.from(d.person_image_base64.replace(/^data:[^,]*,/, ""), "base64"));
  return ok(absolute(publicTryon(await startTryon({ garment, person, source: "api" }))), 202);
});
