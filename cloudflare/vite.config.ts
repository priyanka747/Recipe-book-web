// Vite config for the Cloudflare Pages client build only.
// The Muse build keeps using client/build.mjs; this config aliases the
// Muse space SDK to the Cloudflare shims so the same client source runs
// on Pages. Run via: npm run build:cloudflare
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shim = (file: string) => resolve(root, "cloudflare/shims", file);

/** Client views import actionFields `with { type: "macro" }` (a Bun macro
 *  in the Muse build). Strip the attribute for Vite/Rollup; the fields
 *  shim provides the runtime value. */
const stripMacroAttribute: Plugin = {
  name: "strip-macro-import-attribute",
  enforce: "pre",
  transform(code: string, id: string) {
    if (!/\.(ts|tsx)$/.test(id) || !code.includes('type: "macro"')) return null;
    return code.replace(/\s+with\s*\{\s*type:\s*"macro"\s*\}/g, "");
  },
};

export default defineConfig({
  root: resolve(root, "client"),
  plugins: [stripMacroAttribute, tailwindcss()],
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: [
      { find: /^@hatch\/space-sdk\/client$/, replacement: shim("space-sdk-client.tsx") },
      { find: /^@hatch\/space-sdk\/fields$/, replacement: shim("space-sdk-fields.ts") },
      { find: /^@hatch\/space-sdk$/, replacement: shim("space-sdk.ts") },
    ],
  },
  build: {
    outDir: resolve(root, "dist"),
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
  },
});
