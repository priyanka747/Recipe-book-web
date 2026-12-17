// VIEW layer: Chef's Encyclopedia — browsable/searchable technique index and
// technique pages (what, why, how, timings, equipment, signs, mistakes,
// safety, variations, cuisines, related techniques, recipes using it).
import { useMemo, useState } from "react";
import type { Recipe } from "../models/recipe";
import { TECHNIQUES, TECHNIQUE_BY_ID, searchTechniques, techniquesInText } from "../models/techniques";

export function Techniques(props: {
  recipes: Recipe[];
  initialId: string;
  onOpenRecipe: (r: Recipe) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(props.initialId);
  const selected = TECHNIQUE_BY_ID.get(selectedId) ?? null;
  const list = useMemo(() => searchTechniques(query), [query]);
  const usingRecipes = useMemo(() => {
    if (!selected) return [];
    return props.recipes
      .filter((r) => r.steps.some((s) => techniquesInText(s).some((t) => t.id === selected.id)))
      .slice(0, 12);
  }, [selected, props.recipes]);

  if (selected) {
    const t = selected;
    return (
      <div className="pt-safe">
        <button type="button" onClick={() => setSelectedId("")} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← Chef's Encyclopedia</button>
        <article className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">Chef's Encyclopedia · Cooking technique</p>
          <h1 className="font-display mt-1 text-3xl sm:text-4xl">{t.title}</h1>
          <p className="mt-1 text-sm font-bold text-[var(--dim)]">Also called: {t.aliases.join(", ")}</p>
          <Section title="What it is"><p>{t.what}</p></Section>
          <Section title="Why chefs do it"><p>{t.why}</p></Section>
          <Section title="How, step by step">
            <ol className="space-y-2">
              {t.how.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]">{i + 1}</span>
                  <p className="pt-0.5">{step}</p>
                </li>
              ))}
            </ol>
          </Section>
          <Section title="Temperatures & timings"><p>{t.timings}</p></Section>
          <Section title="Equipment"><p>{t.equipment}</p></Section>
          <Section title="Signs it's done"><p>{t.signs}</p></Section>
          <Section title="Common mistakes & fixes"><p>{t.mistakes}</p></Section>
          <Section title="Safety"><p>{t.safety}</p></Section>
          <Section title="Variations"><p>{t.variations}</p></Section>
          <Section title="Cuisines & dishes that use it"><p>{t.cuisines}</p></Section>
          <Section title="Related techniques">
            <div className="flex flex-wrap gap-2">
              {t.related.map((id) => {
                const rel = TECHNIQUE_BY_ID.get(id);
                return rel ? (
                  <button key={id} type="button" onClick={() => setSelectedId(id)} className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-extrabold">
                    {rel.title}
                  </button>
                ) : null;
              })}
            </div>
          </Section>
          {usingRecipes.length > 0 && (
            <Section title={`Recipes using ${t.title.toLowerCase()}`}>
              <div className="flex flex-wrap gap-2">
                {usingRecipes.map((r) => (
                  <button key={r.ref} type="button" onClick={() => props.onOpenRecipe(r)} className="rounded-full bg-[var(--basil-bg)] px-3.5 py-2 text-sm font-extrabold text-[var(--basil)]">
                    {r.title}
                  </button>
                ))}
              </div>
            </Section>
          )}
          <p className="mt-5 text-xs font-bold text-[var(--dim)]">Original wording, copyright-checked before adding to the Chef's Encyclopedia.</p>
        </article>
      </div>
    );
  }

  return (
    <div className="pt-safe">
      <button type="button" onClick={props.onBack} className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-extrabold">← All recipes</button>
      <h1 className="font-display mt-4 text-3xl sm:text-4xl">Chef's Encyclopedia</h1>
      <p className="mt-1 font-bold text-[var(--dim)]">
        {TECHNIQUES.length} cooking techniques explained — what they are, why chefs use them, and how to do them well.
        Technique words inside recipe steps link straight here.
      </p>
      <label className="sr-only" htmlFor="technique-search">Search techniques</label>
      <input id="technique-search" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder="Search techniques — blanch, tadka, laminating…" className="mt-4 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 font-bold" />
      {list.length === 0 && <p className="mt-6 text-center font-bold text-[var(--dim)]">No technique matches “{query}” yet — suggest it from the enquiry form below.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {list.map((t) => (
          <button key={t.id} type="button" onClick={() => setSelectedId(t.id)} aria-label={`${t.title} technique`}
            className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-sm">
            <h2 className="font-display text-xl">{t.title}</h2>
            <p className="mt-1 line-clamp-3 text-sm text-[var(--dim)]">{t.what}</p>
            <p className="mt-2 text-xs font-extrabold text-[var(--accent)]">How & why →</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}
