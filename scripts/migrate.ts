/** Brings the database up to date: npm run db:migrate. Safe to run again. After changing src/db/schema.ts, run npm run db:generate first. */
import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

const db = await mysql.createConnection(process.env.DATABASE_URL!);
await migrate(drizzle(db), { migrationsFolder: "drizzle" });
await db.end();
console.log("The database is up to date.");
