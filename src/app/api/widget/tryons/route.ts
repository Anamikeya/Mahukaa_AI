import { checkPhoto } from "@/lib/ai";
import { requireGuest } from "@/lib/auth";
import { findGarment } from "@/lib/garments";
import { clientIp, form, HttpError, ok, route, throttle } from "@/lib/http";
import { cleanPerson } from "@/lib/images";
import { holdMs, publicTryon, startTryon } from "@/lib/tryon";

export const maxDuration = 180;
export const POST = route(async (req: Request) => {
  const guest = await requireGuest(req), ip = await clientIp();
  throttle(`wt:${ip}`, 10, 60);
  const fd = await form(req), photo = fd.get("photo");
  if (!(photo instanceof File)) throw new HttpError(400, "Please choose a photo.");
  if (fd.get("consent") !== "yes") throw new HttpError(400, "Please tick the box to continue.");
  const garment = await findGarment(guest.brandId, String(fd.get("garment") ?? ""));
  if (!garment || garment.status !== "active") throw new HttpError(404, "Try-on is not available for this product yet.", "not_found");
  const person = await cleanPerson(Buffer.from(await photo.arrayBuffer()));
  const check = await checkPhoto(person);
  if (check.reject) throw new HttpError(422, check.reject, "photo_rejected");
  // The photo itself is never written to disk here; only the finished look is, for 7 days.
  return ok({ ...publicTryon(await startTryon({ garment, person, source: "widget", guestId: guest.guestId, ip })), cancel_ms: holdMs() }, 202);
});
