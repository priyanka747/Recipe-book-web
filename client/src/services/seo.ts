// SERVICE layer: SEO helpers — page titles/meta, Recipe structured data
// (schema.org JSON-LD), sitemap.xml and robots.txt generation for public
// deployment. Private recipes and account pages are always noindex and are
// never included in the sitemap.
import { TECHNIQUES } from "../models/techniques";
import { INGREDIENTS, type Recipe } from "../models/recipe";
import { DIETARY_BY_ID } from "../models/dietary";

export const SITE_NAME = "MatchMyFridge";
export const SITE_TAGLINE = "What should I cook today? Cook from what you have. No more wastage.";
export const SITE_DOMAIN = "MatchMyFridge.com";
export const SITE_TITLE = "MatchMyFridge | What Should I Cook Today? Cook From What You Have";
export const SITE_DESCRIPTION =
  "What should I cook today? Select ingredients you have and see 1,200+ worldwide recipes ranked by match — like 7/9 ingredients, 78% match. Eggless, vegan, gluten-free, nut-free, no onion-garlic, Jain and 49 dietary restrictions together. No more wastage.";
export const LIBRARY_LAST_MOD = "2026-12-19";

function setMeta(name: string, content: string, attr: "name" | "property" = "name") {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export function recipeTitle(r: Recipe): string {
  const flags = r.dietary
    .filter((d) => ["vegan", "vegetarian", "eggless", "gluten-free", "dairy-free", "nut-free"].includes(d))
    .slice(0, 2)
    .map((d) => DIETARY_BY_ID.get(d)?.label ?? d)
    .join(", ");
  return `${r.title} Recipe${flags ? ` (${flags})` : ""} | ${r.cuisine || r.region} ${r.dishType} in ${r.time} Minutes | MatchMyFridge`;
}
export function recipeDescription(r: Recipe): string {
  const flags = r.dietary.slice(0, 6).map((d) => DIETARY_BY_ID.get(d)?.label ?? d).join(", ");
  return `${r.desc} ${r.cuisine ? `${r.cuisine} ` : ""}${r.course} · ${r.dishType} · ${r.time} minutes · serves ${r.serves}. Dietary: ${flags}. Full ingredients and method, with ingredient match and shopping list.`.slice(0, 300);
}

function isPublic(r: Recipe): boolean {
  return r.source === "library" || r.visibility === "public";
}

/** Updates document title/meta/OG/Twitter and Recipe JSON-LD for the
 *  current view. Private/account views get noindex. */
export function applyPageSeo(opts: { title?: string; description?: string; recipe?: Recipe | null; noindex?: boolean }) {
  const r = opts.recipe ?? null;
  const title = r ? recipeTitle(r) : opts.title ?? SITE_TITLE;
  const description = r ? recipeDescription(r) : opts.description ?? SITE_DESCRIPTION;
  document.title = title;
  setMeta("description", description);
  setMeta("og:title", title, "property");
  setMeta("og:description", description, "property");
  setMeta("og:type", r ? "article" : "website", "property");
  setMeta("og:url", `${window.location.origin}${window.location.pathname}`, "property");
  setMeta("og:image", `${window.location.origin}/og-image.svg`, "property");
  setMeta("twitter:image", `${window.location.origin}/og-image.svg`);
  setMeta("twitter:card", "summary_large_image");
  setMeta("twitter:title", title);
  setMeta("twitter:description", description);
  setMeta("robots", opts.noindex || (r && !isPublic(r)) ? "noindex, nofollow" : "index, follow");
  // Canonical: path without query/hash (deployment origin is the host's).
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = `${window.location.origin}${window.location.pathname}`;

  const old = document.getElementById("recipe-jsonld");
  if (old) old.remove();
  if (r && isPublic(r)) {
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "recipe-jsonld";
    const data = {
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: r.title,
      description: r.desc,
      recipeCategory: r.course,
      recipeCuisine: r.cuisine || r.region,
      totalTime: `PT${r.time}M`,
      recipeYield: `${r.serves} servings`,
      keywords: [r.dishType, r.course, r.cuisine, ...r.dietary.map((d) => DIETARY_BY_ID.get(d)?.label ?? d)].filter(Boolean).join(", "),
      suitableForDiet: r.dietary
        .map((d) => ({ vegan: "https://schema.org/VeganDiet", vegetarian: "https://schema.org/VegetarianDiet", "gluten-free": "https://schema.org/GlutenFreeDiet", "low-calorie": "https://schema.org/LowCalorieDiet", "low-fat": "https://schema.org/LowFatDiet", diabetic: "https://schema.org/DiabeticDiet" })[d])
        .filter(Boolean),
      recipeIngredient: r.ing.map((i) => `${i.qty || ""} ${i.unit} ${i.label}`.trim()),
      recipeInstructions: r.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })),
      ...(r.ratingCount > 0
        ? { aggregateRating: { "@type": "AggregateRating", ratingValue: r.ratingAvg, ratingCount: r.ratingCount } }
        : {}),
      ...(r.photo ? { image: r.photo.startsWith("data:") ? undefined : r.photo } : {}),
    };
    // Escape "<" so recipe text can never break out of the script element.
    script.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
    document.head.appendChild(script);
  }
}

/* ---------------- sitemap.xml + robots.txt ---------------- */
export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
export interface SitemapEntry { loc: string; lastmod: string }
export function buildSitemapEntries(
  baseUrl: string,
  recipes: Recipe[],
  facets: { courses: string[]; dishTypes: string[]; regions: string[]; dietary: string[] },
  userUpdatedAt: Map<string, string>,
): SitemapEntry[] {
  const base = baseUrl.replace(/\/$/, "");
  const entries: SitemapEntry[] = [
    { loc: `${base}/`, lastmod: LIBRARY_LAST_MOD },
    { loc: `${base}/#/documentation`, lastmod: LIBRARY_LAST_MOD },
  ];
  for (const c of facets.courses) entries.push({ loc: `${base}/#/category/${slugify(c)}`, lastmod: LIBRARY_LAST_MOD });
  for (const d of facets.dishTypes) entries.push({ loc: `${base}/#/dish-type/${slugify(d)}`, lastmod: LIBRARY_LAST_MOD });
  for (const r of facets.regions) entries.push({ loc: `${base}/#/cuisine/${slugify(r)}`, lastmod: LIBRARY_LAST_MOD });
  for (const d of facets.dietary) entries.push({ loc: `${base}/#/dietary/${slugify(d)}`, lastmod: LIBRARY_LAST_MOD });
  entries.push({ loc: `${base}/#/encyclopedia`, lastmod: LIBRARY_LAST_MOD });
  entries.push({ loc: `${base}/#/chefs-encyclopedia`, lastmod: LIBRARY_LAST_MOD });
  for (const t of TECHNIQUES) {
    entries.push({ loc: `${base}/#/techniques/${t.id}`, lastmod: LIBRARY_LAST_MOD });
  }
  entries.push({ loc: `${base}/#/developer-api`, lastmod: LIBRARY_LAST_MOD });
  for (const c of ["gujarati", "punjabi", "south-indian", "pastries", "pancakes", "mug-cakes", "components", "gluten-free-eggless-dairy-free"]) {
    entries.push({ loc: `${base}/#/collection/${c}`, lastmod: LIBRARY_LAST_MOD });
  }
  for (const i of INGREDIENTS) {
    entries.push({ loc: `${base}/#/ingredients/${i.id}`, lastmod: LIBRARY_LAST_MOD });
  }
  for (const r of recipes) {
    if (!isPublic(r)) continue; // private recipes are never listed
    const slug = r.ref.startsWith("lib:") ? r.ref.slice(4) : `community-${r.ref.slice(5)}-${slugify(r.title)}`;
    entries.push({
      loc: `${base}/#/recipe/${slug}`,
      lastmod: (userUpdatedAt.get(r.ref) ?? LIBRARY_LAST_MOD).slice(0, 10),
    });
  }
  return entries;
}
export function buildSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((e) => `  <url>\n    <loc>${e.loc.replace(/&/g, "&amp;")}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
export function buildRobotsTxt(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "# Private recipes and account pages are never indexable:",
    "Disallow: /#/account",
    "Disallow: /#/my-recipes",
    "Disallow: /#/shopping",
    "Disallow: /#/meal-plan",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}
export function downloadText(filename: string, text: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
