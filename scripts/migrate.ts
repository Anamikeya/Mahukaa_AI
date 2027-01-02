/** Brings the database up to date: npm run db:migrate. Safe to run again. After changing src/db/schema.ts, run npm run db:generate first. */
import "dotenv/config";
import { updateDb } from "../src/db/update";

await updateDb();
