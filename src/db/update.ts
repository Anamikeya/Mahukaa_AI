import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

/** Runs the new files in drizzle/, once each. Hosting may start several servers together, so they take turns. */
export async function updateDb() {
  const c = await mysql.createConnection(process.env.DATABASE_URL!);
  try {
    const [rows] = await c.query("select get_lock(concat(database(), ':update'), 30) as ok");
    if ((rows as { ok: number | null }[])[0]?.ok !== 1) throw new Error("Another server is still updating the database.");
    await migrate(drizzle(c), { migrationsFolder: "drizzle" });
    console.log("The database is up to date.");
  } finally { await c.end(); } // also lets go of the lock
}
