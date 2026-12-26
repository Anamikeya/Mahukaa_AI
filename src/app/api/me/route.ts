import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, body, ok, route } from "@/lib/http";

const inches = z.number().min(15, "Please enter inches, between 15 and 80.").max(80, "Please enter inches, between 15 and 80.").optional();
export const PATCH = route(async (req: Request) => {
  assertSameOrigin(req);
  const u = await requireUser();
  const measurements = await body(req, z.object({ bust: inches, waist: inches, hip: inches }));
  await db.update(users).set({ measurements }).where(eq(users.id, u.id));
  return ok({ measurements });
});
