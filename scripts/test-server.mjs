// The app on port 3201 with placeholders and no payments, whatever .env says. Used by the end-to-end tests.
import { spawn } from "node:child_process";
import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3201"], { stdio: "inherit", env: process.env });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill());
child.on("exit", (code) => process.exit(code ?? 0));
