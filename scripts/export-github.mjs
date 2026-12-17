#!/usr/bin/env node
// Refresh the text-only GitHub export and secret-scan it.
//
// Usage: node scripts/export-github.mjs [exportDir]
//   exportDir defaults to ~/workspace/exports/recipe-book-web
//
// The export is what gets pushed to github.com/priyanka747/Recipe-book-web
// and what Cloudflare Pages builds. It contains only text/source files:
// no binaries, no databases, no build caches, no icons, no Muse runtime
// files. package.json in the export is package.cloudflare.json (no
// @hatch/space-sdk dependency — Cloudflare aliases it to local shims).
// The script fails loudly if a likely secret or an oversized file sneaks in.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? join(homedir(), "workspace/exports/recipe-book-web");

const INCLUDE_DIRS = ["client/src", "server/src", "cloudflare", "drizzle", "scripts", "public"];
const INCLUDE_FILES = [
  "README.md", "DATA-PLAN.md", "LICENSE", ".env.example", ".gitignore",
  "wrangler.toml", "client/index.html", "client/tsconfig.json",
  "server/tsconfig.json", "tsconfig.base.json",
];
const EXCLUDE = [
  /(^|\/)node_modules\//, /(^|\/)dist\//, /\.tsbuildinfo$/, /\.db(-wal|-shm)?$/,
  /\.(png|jpg|jpeg|webp|gif|ico|woff2?|ttf)$/i, /(^|\/)\.harness\//,
  /(^|\/)audits\//, /(^|\/)\.space-build/, /(^|\/)\.wrangler\//,
  /client\/src\/assets\//,
];
const MAX_FILE_BYTES = 1_000_000; // GitHub push safety; largest chunk ~300 KB

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const sources = [];
for (const dir of INCLUDE_DIRS) {
  for (const file of walk(join(root, dir))) sources.push(relative(root, file));
}
sources.push(...INCLUDE_FILES);

const kept = sources.filter((rel) => !EXCLUDE.some((rx) => rx.test(rel)));
const dropped = sources.filter((rel) => !kept.includes(rel));

// Fresh export directory (only ever deletes inside the export path).
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const rel of kept) {
  mkdirSync(join(out, dirname(rel)), { recursive: true });
  copyFileSync(join(root, rel), join(out, rel));
}
// Export package.json = Cloudflare package (no Muse SDK dependency).
copyFileSync(join(root, "package.cloudflare.json"), join(out, "package.json"));
copyFileSync(join(root, "package.cloudflare.json"), join(out, "package.cloudflare.json"));

// Secret scan: real-looking keys/tokens. Placeholders (REPLACE_ME, test
// stubs in docs) are allowed; anything shaped like a live secret fails.
const SECRET_PATTERNS = [
  [/sk_(live|test)_[A-Za-z0-9]{16,}/, "Stripe secret key"],
  [/pk_(live|test)_[A-Za-z0-9]{16,}/, "Stripe publishable key (keep in Cloudflare env, not repo)"],
  [/whsec_[A-Za-z0-9]{16,}/, "Stripe webhook secret"],
  [/rk_(live|test)_[A-Za-z0-9]{16,}/, "Stripe restricted key"],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, "GitHub token"],
  [/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, "private key"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
];
let failures = 0;
let largest = { rel: "", bytes: 0 };
const exported = walk(out).map((f) => relative(out, f)).sort();
for (const rel of exported) {
  const full = join(out, rel);
  const bytes = statSync(full).size;
  if (bytes > largest.bytes) largest = { rel, bytes };
  if (bytes > MAX_FILE_BYTES) {
    console.error(`TOO LARGE: ${rel} is ${bytes} bytes (cap ${MAX_FILE_BYTES})`);
    failures++;
  }
  const text = readFileSync(full, "utf8");
  for (const [rx, label] of SECRET_PATTERNS) {
    if (rx.test(text)) {
      console.error(`SECRET? ${label} pattern found in ${rel}`);
      failures++;
    }
  }
}

// Guard: wrangler.toml must carry the real D1 database_id. A placeholder
// here breaks the Cloudflare deploy ("Invalid database UUID"), so fail
// loudly instead of exporting it.
const wrangler = readFileSync(join(root, "wrangler.toml"), "utf8");
if (/database_id\s*=\s*"REPLACE_WITH_D1_DATABASE_ID"/.test(wrangler) || !/database_id\s*=\s*"[0-9a-f-]{36}"/.test(wrangler)) {
  console.error("wrangler.toml database_id is missing or still the placeholder — set the real D1 database_id before exporting.");
  process.exit(1);
}

console.log(`Export refreshed: ${out}`);
console.log(`Files: ${exported.length}, largest: ${largest.rel} (${largest.bytes} bytes)`);
if (dropped.length) console.log(`Excluded (binary/cache): ${dropped.join(", ")}`);
try {
  const grep = execFileSync("grep", ["-rl", "@hatch/space-sdk", out], { encoding: "utf8" })
    .trim().split("\n").filter(Boolean)
    .map((f) => relative(out, f))
    // Shims, vite/worker aliases, docs and this script mention it by design;
    // what must not exist is a package dependency or an unresolved import.
    .filter((rel) => !/^(cloudflare\/|README\.md|DATA-PLAN\.md|scripts\/export-github\.mjs|package\.json|package\.cloudflare\.json|\.gitignore)/.test(rel));
  const pkg = JSON.parse(readFileSync(join(out, "package.json"), "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if ("@hatch/space-sdk" in deps) { console.error("package.json still depends on @hatch/space-sdk"); failures++; }
  console.log(`Files mentioning @hatch/space-sdk outside adapter/docs (imports aliased at build): ${grep.length}`);
} catch { /* grep exit 1 = no matches */ }
if (failures) { console.error(`\n${failures} problem(s) — do not push.`); process.exit(1); }
console.log("Secret scan clean. Safe to push.");
