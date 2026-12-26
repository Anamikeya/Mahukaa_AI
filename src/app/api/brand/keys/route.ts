import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { createKey, requireBrand } from "@/lib/auth";
import { assertSameOrigin, body, HttpError, ok, route } from "@/lib/http";

export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), { kind } = await body(req, z.object({ kind: z.enum(["secret", "public"]) }));
  if ((await db.select({ id: apiKeys.id }).from(apiKeys).where(eq(apiKeys.brandId, b.id))).length >= 10) throw new HttpError(400, "You can have up to 10 keys. Delete one first.");
  return ok({ key: await createKey(b.id, kind) }, 201);
});
export const DELETE = route(async (req: Request) => {
  assertSameOrigin(req);
  const b = await requireBrand(), { id } = await body(req, z.object({ id: z.number().int() }));
  await db.delete(apiKeys).where(and(eq(apiKeys.id, id), eq(apiKeys.brandId, b.id)));
  return ok({ ok: true });
});
