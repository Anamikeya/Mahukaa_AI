/** Makes an existing account a platform admin: npm run admin -- you@example.com */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { closeDb, db } from "../src/db";
import { users } from "../src/db/schema";

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error("Usage: npm run admin -- you@example.com");
const [r] = await db.update(users).set({ isAdmin: true }).where(eq(users.email, email));
console.log(r.affectedRows ? `${email} is now an admin.` : `No account uses ${email}. Sign up on the site first.`);
await closeDb();
