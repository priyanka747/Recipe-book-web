// Cloudflare Pages build: client (Vite) + worker (esbuild) + static files.
//   npm run build:cloudflare        (Pages build command)
//   output directory: dist          (Pages build output setting)
//
// Produces dist/index.html + dist/assets/* (client), dist/_worker.js
// (Pages advanced-mode worker: /api/actions, /api/v1, /api/billing),
// dist/sitemap.xml, dist/robots.txt, dist/_headers.
// The Muse SDK is aliased to cloudflare/shims/* in both bundles, so no
// @hatch/space-sdk dependency is needed on Cloudflare.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const bin = (name) => join(root, "node_modules", ".bin", name);

// 1. Client bundle (Vite + Tailwind, SDK aliased to shims).
execFileSync(bin("vite"), ["build", "--config", join(root, "cloudflare/vite.config.ts")], {
  cwd: root, stdio: "inherit",
});

// 2. Worker bundle (Pages advanced mode). esbuild alias swaps the SDK.
await build({
  entryPoints: [join(root, "cloudflare/worker.ts")],
  outfile: join(dist, "_worker.js"),
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  minify: true,
  alias: {
    "@hatch/space-sdk": join(root, "cloudflare/shims/space-sdk.ts"),
  },
  logLevel: "info",
});

// 3. Sitemap + robots. Canonical domain is MatchMyFridge.com (bought right
//    before launch); set SITE_URL=https://<project>.pages.dev in Pages env
//    vars for the tester deployment if you want sitemap URLs to match it.
mkdirSync(dist, { recursive: true });
const siteUrl = (process.env.SITE_URL ?? "").replace(/\/$/, "");
for (const file of ["sitemap.xml", "robots.txt", "og-image.svg"]) {
  const src = join(root, "public", file);
  if (!existsSync(src)) continue;
  let text = readFileSync(src, "utf8");
  if (siteUrl) {
    text = text.split("https://matchmyfridge.com").join(siteUrl);
    text = text.split("https://matchmyfridge.pages.dev").join(siteUrl);
  }
  writeFileSync(join(dist, file), text);
}
// SEO canonical/OG URLs in index.html follow SITE_URL too, so buying the
// domain later is one env-var change (SITE_URL=https://matchmyfridge.com).
if (siteUrl) {
  const indexPath = join(dist, "index.html");
  if (existsSync(indexPath)) {
    writeFileSync(indexPath, readFileSync(indexPath, "utf8").split("https://matchmyfridge.pages.dev").join(siteUrl));
  }
}

// 4. _headers (belt-and-braces: the worker also sets these on every reply;
//    _headers covers any static response served without the worker).
const headersSrc = join(root, "cloudflare/_headers");
if (existsSync(headersSrc)) copyFileSync(headersSrc, join(dist, "_headers"));

console.log("Cloudflare build ready in dist/ (index.html, assets/, _worker.js, sitemap.xml, robots.txt)");
