// The page's own inline script only runs if the Caddyfile allows its exact text.
// Run with --write after changing that script.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const page = readFileSync("dist/index.html", "utf8");
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error(`Expected one inline script in the page, found ${scripts.length}.`);

const wanted = `'sha256-${createHash("sha256").update(scripts[0][1]).digest("base64")}'`;
const rules = readFileSync("Caddyfile", "utf8");
if (!rules.includes(wanted)) {
  if (!process.argv.includes("--write")) {
    throw new Error("The inline script changed. Run: node scripts/check-csp.mjs --write");
  }
  writeFileSync("Caddyfile", rules.replace(/'sha256-[^']*'/, wanted));
}
