// Copyright & uniqueness check — run before adding any library recipe:
//   bun scripts/check-copyright.ts
// Fails (exit 1) on: duplicate ids/titles, unknown ingredient ids,
// onion/garlic or egg flag mismatches, "Gluten-Free, Eggless, Dairy-Free"
// titles that do not derive all three tags, copied-source markers
// (URLs, ©, "adapted from"), and near-verbatim text (>=85% shared 8-word
// shingles with another library recipe). Warns at >=55% similarity.
// Dish names and ingredient lists are facts; written expression is what
// copyright protects, so this scans description + steps + tip wording.
import { LIBRARY, INGREDIENTS } from "../client/src/models/recipe";

let failures = 0;
const fail = (msg: string) => { failures++; console.error(`FAIL ${msg}`); };

const ingIds = new Set(INGREDIENTS.map((i) => i.id));
const seenRef = new Map<string, string>();
const seenTitle = new Map<string, string>();
for (const r of LIBRARY) {
  if (seenRef.has(r.ref)) fail(`duplicate id ${r.ref} (${r.title} / ${seenRef.get(r.ref)})`);
  seenRef.set(r.ref, r.title);
  const t = r.title.toLowerCase().replace(/\s+/g, " ").trim();
  if (seenTitle.has(t)) fail(`duplicate title "${r.title}"`);
  seenTitle.set(t, r.ref);
  for (const i of r.ing) if (!ingIds.has(i.id)) fail(`${r.title}: unknown ingredient ${i.id}`);
  if (!r.og && r.ing.some((i) => /^(onion|garlic|shallot|leek|spring-onion)/.test(i.id)))
    fail(`${r.title}: tagged no onion/garlic but lists onion/garlic`);
  if (!r.egg && r.ing.some((i) => i.id === "eggs" || i.id === "egg"))
    fail(`${r.title}: tagged eggless but lists eggs`);
  if (/gluten-free, eggless, dairy-free/i.test(r.title) &&
      !["gluten-free", "eggless", "dairy-free"].every((d) => r.dietary.includes(d)))
    fail(`${r.title}: title claims GF+eggless+DF but tags are ${r.dietary.join(",")}`);
  const text = `${r.desc} ${r.steps.join(" ")} ${r.tip}`;
  if (/https?:\/\/|©|adapted from|copyright/i.test(text))
    fail(`${r.title}: copied-source marker in text`);
}

function shingles(text: string): Set<string> {
  const words = text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 8 <= words.length; i++) out.add(words.slice(i, i + 8).join(" "));
  return out;
}
const sets = LIBRARY.map((r) => ({ title: r.title, set: shingles(`${r.desc} ${r.steps.join(" ")} ${r.tip}`) }));
const warnings: string[] = [];
for (let a = 0; a < sets.length; a++) {
  for (let b = a + 1; b < sets.length; b++) {
    const A = sets[a]!, B = sets[b]!;
    if (!A.set.size || !B.set.size) continue;
    let shared = 0;
    for (const s of A.set) if (B.set.has(s)) shared++;
    const containment = shared / Math.min(A.set.size, B.set.size);
    if (containment >= 0.85) fail(`near-verbatim: "${A.title}" vs "${B.title}" (${Math.round(containment * 100)}%)`);
    else if (containment >= 0.55) warnings.push(`warn ${Math.round(containment * 100)}% "${A.title}" vs "${B.title}"`);
  }
}
for (const w of warnings.slice(0, 30)) console.warn(w);
const gf = LIBRARY.filter((r) => ["gluten-free", "eggless", "dairy-free"].every((d) => r.dietary.includes(d)));
console.log(`Checked ${LIBRARY.length} recipes, ${INGREDIENTS.length} ingredients. GF+eggless+DF: ${gf.length}. Warnings: ${warnings.length}. Failures: ${failures}.`);
process.exit(failures ? 1 : 0);
