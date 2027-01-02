// Runs on Hostinger instead of the Next.js build: unpacks the finished build made by deploy/hostinger.sh and completes it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const out = ".next/standalone";
fs.rmSync(".next", { recursive: true, force: true });
execFileSync("tar", ["xzf", "prebuilt.tgz"], { stdio: "inherit" });
// The libraries the server needs were left out to keep the upload small. They come from what npm just installed.
for (const f of fs.readFileSync("prebuilt.list", "utf8").split("\n").filter(Boolean)) {
  fs.mkdirSync(path.dirname(`${out}/${f}`), { recursive: true });
  fs.copyFileSync(f, `${out}/${f}`);
}
fs.cpSync("drizzle", `${out}/drizzle`, { recursive: true }); // the server updates the database from these when it starts
fs.cpSync("public", `${out}/public`, { recursive: true });
fs.cpSync(".next/static", `${out}/.next/static`, { recursive: true });
console.log("The finished build is in place.");
