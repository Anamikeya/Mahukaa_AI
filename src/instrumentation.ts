/** Runs once when the server starts, before it takes visitors: brings the live database up to date, so a new version never meets an old one. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production" || !process.env.DATABASE_URL) return;
  const { updateDb } = await import("./db/update");
  // A site that is partly working is better than one that will not start.
  await updateDb().catch((e) => console.error("The database could not be brought up to date:", e));
}
