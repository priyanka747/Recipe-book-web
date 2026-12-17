// MODEL layer: copyright / originality check that runs BEFORE a recipe is
// added — in the create/edit form (against the whole library + community)
// and again on the server in saveRecipe (against community recipes).
// Ingredient lists and dish names are facts; what copyright protects is the
// written expression (description, method wording, tips) and photos. So the
// check requires a rights declaration + source credit where needed, photo
// rights, and scans the written text for near-verbatim copying.

export const RIGHTS_BASES = [
  { id: "original", label: "My own original recipe", help: "I created it and wrote it in my own words." },
  { id: "family-traditional", label: "Family / traditional recipe", help: "Passed down or a traditional dish, written up by me in my own words." },
  { id: "adapted-permission", label: "Adapted from a source (with permission or rewritten)", help: "Inspired by a book, website or cook — credited below, method rewritten in my own words, or I have permission." },
  { id: "public-domain", label: "Public domain source", help: "From a public-domain source, credited below." },
  { id: "remix-credit", label: "Remix of a MatchMyFridge recipe", help: "Forked from the library or community with the original credit kept. Rewrite it in your own words before publishing." },
] as const;

export type RightsBasis = (typeof RIGHTS_BASES)[number]["id"] | "undeclared";

export const RIGHTS_LABEL: Record<string, string> = Object.fromEntries(
  RIGHTS_BASES.map((b) => [b.id, b.label]),
);

export interface CopyrightInput {
  title: string;
  desc: string;
  steps: string[];
  tip: string;
  sourceCredit: string;
  rightsBasis: RightsBasis;
  copyrightAttested: boolean;
  photo: string;
  photoRightsAttested: boolean;
  visibility: "public" | "private";
  imported: boolean;
}

export interface CopyrightCandidate {
  ref: string;
  title: string;
  desc: string;
  steps: string[];
  tip: string;
}

export interface CopyrightResult {
  status: "passed" | "blocked";
  blockers: string[];
  warnings: string[];
  closestTitle: string;
  similarity: number; // 0..1 containment of 8-word shingles vs closest recipe
}

export function normalizeWords(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean);
}

/** 8-word shingles of the written expression (desc + steps + tip). */
export function textShingles(desc: string, steps: string[], tip: string): Set<string> {
  const words = normalizeWords([desc, ...steps, tip].join(" "));
  const out = new Set<string>();
  if (words.length < 8) {
    if (words.length) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i + 8 <= words.length; i++) out.add(words.slice(i, i + 8).join(" "));
  return out;
}

/** Share of the shorter text that appears verbatim in the other (0..1). */
export function textSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const s of a) if (b.has(s)) shared++;
  return shared / Math.min(a.size, b.size);
}

const SOURCE_REQUIRED: RightsBasis[] = ["adapted-permission", "public-domain", "remix-credit"];

export function checkCopyright(
  input: CopyrightInput,
  existing: CopyrightCandidate[],
  excludeRef = "",
): CopyrightResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (input.rightsBasis === "undeclared") {
    blockers.push("Choose where this recipe comes from (the copyright check needs a rights declaration before adding).");
  }
  if (SOURCE_REQUIRED.includes(input.rightsBasis) && !input.sourceCredit.trim()) {
    blockers.push("Add a source credit — adapted, public-domain and remix recipes must name where they came from.");
  }
  if (input.imported && (input.rightsBasis === "original" || input.rightsBasis === "family-traditional")) {
    blockers.push("This recipe was imported from a link or pasted text, so it can't be declared fully original — choose “Adapted from a source”, keep the source credit, and rewrite the method in your own words.");
  }
  const privateRemix = input.rightsBasis === "remix-credit" && input.visibility === "private";
  if (!input.copyrightAttested && !privateRemix) {
    blockers.push(
      input.visibility === "public"
        ? "Tick the copyright confirmation to publish: your own words, or permission to share, with credit where due."
        : "Tick the copyright confirmation before adding: your own words, or permission to share, with credit where due.",
    );
  }
  if (input.photo && !input.photoRightsAttested) {
    blockers.push("Confirm the photo is yours or you have permission to use it — photos are copyrighted too.");
  }
  if (input.rightsBasis === "original" && /https?:\/\//i.test(input.sourceCredit)) {
    warnings.push("You declared this fully original but credited a website — if it was adapted from there, switch the declaration to “Adapted from a source”.");
  }

  // Near-verbatim scan against existing recipes' written text.
  const mine = textShingles(input.desc, input.steps, input.tip);
  let closestTitle = "";
  let similarity = 0;
  for (const other of existing) {
    if (other.ref === excludeRef) continue;
    const sim = textSimilarity(mine, textShingles(other.desc, other.steps, other.tip));
    if (sim > similarity) { similarity = sim; closestTitle = other.title; }
  }
  const pct = Math.round(similarity * 100);
  if (similarity >= 0.85) {
    if (privateRemix) {
      warnings.push(`This is still ${pct}% word-for-word the same as “${closestTitle}”. That's fine as a private remix with credit kept — rewrite it in your own words before publishing.`);
    } else {
      blockers.push(`This text is ${pct}% word-for-word the same as “${closestTitle}” — that reads as copied. Rewrite the description and method in your own words${input.visibility === "public" ? ", or keep it private as a credited remix" : ""}.`);
    }
  } else if (similarity >= 0.55) {
    warnings.push(`This is ${pct}% similar in wording to “${closestTitle}”. Make sure the method is written in your own words and credit the source if it inspired you.`);
  }

  return {
    status: blockers.length ? "blocked" : "passed",
    blockers,
    warnings,
    closestTitle,
    similarity: Math.round(similarity * 1000) / 1000,
  };
}
