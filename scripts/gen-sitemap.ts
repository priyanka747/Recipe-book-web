// Regenerates public/sitemap.xml from the library. Run after library batches:
//   bun scripts/gen-sitemap.ts [baseUrl]
import { writeFileSync } from "node:fs";
import { LIBRARY, COURSES, DISH_TYPES, REGIONS, DIETARY } from "../client/src/models/recipe";
import { buildSitemapEntries, buildSitemapXml, buildRobotsTxt } from "../client/src/services/seo";

const base = process.argv[2] ?? "https://matchmyfridge.com";
const entries = buildSitemapEntries(base, LIBRARY, {
  courses: COURSES, dishTypes: DISH_TYPES, regions: REGIONS, dietary: DIETARY.map((d) => d.id),
}, new Map());
writeFileSync(new URL("../public/sitemap.xml", import.meta.url), buildSitemapXml(entries));
writeFileSync(new URL("../public/robots.txt", import.meta.url), buildRobotsTxt(base));
console.log(`Sitemap: ${entries.length} URLs (base ${base}). Dal Dhokli included: ${entries.some((e) => e.loc.includes("/recipe/dal-dhokli"))}`);
