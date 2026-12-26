import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const g = globalThis as unknown as { __mkPool?: mysql.Pool };
function pool() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  // Small pool: shared hosting caps database connections.
  return (g.__mkPool ??= mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 8, charset: "utf8mb4", timezone: "Z" }));
}

let _db: MySql2Database<typeof schema> | undefined;
/** Connects on first use, so a build does not need a database. */
export const db = new Proxy({} as MySql2Database<typeof schema>, {
  get(_t, prop) {
    _db ??= drizzle(pool(), { schema, mode: "default" });
    const v = (_db as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(_db) : v;
  },
});
export const closeDb = async () => { await g.__mkPool?.end(); g.__mkPool = undefined; _db = undefined; };
