import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { photos } from "@/db/schema";
import { checkPhoto } from "@/lib/ai";
import { newId, requireUser } from "@/lib/auth";
import { assertSameOrigin, form, HttpError, ok, route, throttle } from "@/lib/http";
import { cleanPerson, quickTips } from "@/lib/images";
import { save, signedUrl } from "@/lib/storage";

const MAX_PHOTOS = 6;
const view = (p: typeof photos.$inferSelect) => ({ id: p.publicId, url: signedUrl(p.file), tips: p.check.tips });

export const GET = route(async () => ok({ photos: (await db.select().from(photos).where(eq(photos.userId, (await requireUser()).id)).orderBy(desc(photos.id))).map(view) }));

export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  throttle(`photo:${u.id}`, 15, 600);
  const file = (await form(req)).get("photo");
  if (!(file instanceof File)) throw new HttpError(400, "Please choose a photo.");
  if ((await db.select({ id: photos.id }).from(photos).where(eq(photos.userId, u.id))).length >= MAX_PHOTOS) throw new HttpError(400, `You can keep up to ${MAX_PHOTOS} photos. Please delete one first.`, "photo_limit");
  const clean = await cleanPerson(Buffer.from(await file.arrayBuffer()));
  const [ai, tips] = await Promise.all([checkPhoto(clean), quickTips(clean)]);
  if (ai.reject) throw new HttpError(422, ai.reject, "photo_rejected");
  const publicId = newId();
  const name = await save("private", `${publicId}-photo.jpg`, clean);
  await db.insert(photos).values({ publicId, userId: u.id, file: name, check: { tips: ai.tips.length ? ai.tips : tips } });
  return ok({ photo: view((await db.select().from(photos).where(eq(photos.publicId, publicId)))[0]) }, 201);
});
