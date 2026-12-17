// MODEL layer: interface languages. Core chrome (navigation, headings,
// search, filters) is translated; recipe content stays in its original
// language. Language choice is kept on the device.
export type Lang = "en" | "es" | "fr" | "hi" | "gu";
export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
];
const STRINGS: Record<string, Record<Lang, string>> = {
  recipes: { en: "Recipes", es: "Recetas", fr: "Recettes", hi: "रेसिपी", gu: "રેસિપી" },
  create: { en: "Create", es: "Crear", fr: "Créer", hi: "बनाएँ", gu: "બનાવો" },
  shopping: { en: "Shopping", es: "Compra", fr: "Courses", hi: "खरीदारी", gu: "ખરીદી" },
  plan: { en: "Plan", es: "Plan", fr: "Planning", hi: "योजना", gu: "યોજના" },
  help: { en: "Help", es: "Ayuda", fr: "Aide", hi: "मदद", gu: "મદદ" },
  account: { en: "My account", es: "Mi cuenta", fr: "Mon compte", hi: "मेरा खाता", gu: "મારું ખાતું" },
  signIn: { en: "Sign in", es: "Iniciar sesión", fr: "Se connecter", hi: "साइन इन", gu: "સાઇન ઇન" },
  heroTitle: {
    en: "What should I cook today?", es: "¿Qué puedes cocinar hoy?", fr: "Que cuisiner aujourd'hui ?",
    hi: "आज आप क्या बना सकते हैं?", gu: "આજે તમે શું બનાવી શકો?",
  },
  heroSub: {
    en: "Cook from what you have. No more wastage — tap your ingredients and recipes rank by match, like 7/9 · 78%.",
    es: "Toca los ingredientes que tienes: las recetas se ordenan por coincidencia.",
    fr: "Touchez vos ingrédients — les recettes se classent par correspondance.",
    hi: "अपनी सामग्री चुनें — रेसिपी मैच के अनुसार क्रम में आएँगी।",
    gu: "તમારી પાસેની સામગ્રી પસંદ કરો — રેસિપી મેચ પ્રમાણે ગોઠવાશે.",
  },
  searchRecipes: {
    en: "Search recipes… try “eggless vanilla cake”", es: "Buscar recetas…",
    fr: "Rechercher des recettes…", hi: "रेसिपी खोजें…", gu: "રેસિપી શોધો…",
  },
  ingredientsYouHave: {
    en: "Ingredients you have", es: "Ingredientes que tienes", fr: "Vos ingrédients",
    hi: "आपके पास की सामग्री", gu: "તમારી પાસેની સામગ્રી",
  },
  selected: { en: "selected", es: "seleccionados", fr: "sélectionnés", hi: "चयनित", gu: "પસંદ કરેલ" },
  clear: { en: "Clear", es: "Borrar", fr: "Effacer", hi: "साफ़ करें", gu: "સાફ કરો" },
  hide: { en: "Hide", es: "Ocultar", fr: "Masquer", hi: "छिपाएँ", gu: "છુપાવો" },
  show: { en: "Show", es: "Mostrar", fr: "Afficher", hi: "दिखाएँ", gu: "બતાવો" },
  allRecipes: { en: "All recipes", es: "Todas", fr: "Toutes", hi: "सभी रेसिपी", gu: "બધી રેસિપી" },
  myRecipes: { en: "My Recipes", es: "Mis recetas", fr: "Mes recettes", hi: "मेरी रेसिपी", gu: "મારી રેસિપી" },
  library: { en: "Library", es: "Biblioteca", fr: "Bibliothèque", hi: "लाइब्रेरी", gu: "લાઇબ્રેરી" },
  community: { en: "Community", es: "Comunidad", fr: "Communauté", hi: "समुदाय", gu: "સમુદાય" },
  saved: { en: "Saved", es: "Guardadas", fr: "Enregistrées", hi: "सहेजी गई", gu: "સાચવેલી" },
  dietary: {
    en: "Dietary restrictions (select as many as you need — recipes must match all)",
    es: "Restricciones alimentarias (elige varias: deben cumplirse todas)",
    fr: "Restrictions alimentaires (plusieurs choix possibles — toutes doivent correspondre)",
    hi: "आहार प्रतिबंध (कई चुनें — सभी लागू होंगे)",
    gu: "આહાર પ્રતિબંધો (ઘણા પસંદ કરો — બધા લાગુ પડશે)",
  },
  moreDietary: {
    en: "More dietary filters", es: "Más filtros alimentarios", fr: "Plus de filtres alimentaires",
    hi: "और आहार फ़िल्टर", gu: "વધુ આહાર ફિલ્ટર",
  },
  clearAll: { en: "Clear all", es: "Borrar todo", fr: "Tout effacer", hi: "सभी साफ़ करें", gu: "બધું સાફ કરો" },
  bestMatches: {
    en: "Best matches for your ingredients", es: "Mejores coincidencias", fr: "Meilleures correspondances",
    hi: "आपकी सामग्री के लिए सर्वोत्तम मैच", gu: "તમારી સામગ્રી માટે શ્રેષ્ઠ મેચ",
  },
  worldRecipes: {
    en: "Recipes from around the world", es: "Recetas del mundo", fr: "Recettes du monde entier",
    hi: "दुनिया भर की रेसिपी", gu: "દુનિયાભરની રેસિપી",
  },
  recipesCount: { en: "recipes", es: "recetas", fr: "recettes", hi: "रेसिपी", gu: "રેસિપી" },
  showMore: { en: "Show more recipes", es: "Mostrar más recetas", fr: "Afficher plus de recettes", hi: "और रेसिपी दिखाएँ", gu: "વધુ રેસિપી બતાવો" },
  dishType: { en: "Dish type", es: "Tipo de plato", fr: "Type de plat", hi: "व्यंजन प्रकार", gu: "વાનગીનો પ્રકાર" },
  time: { en: "Time", es: "Tiempo", fr: "Temps", hi: "समय", gu: "સમય" },
  region: { en: "Cuisine / region", es: "Cocina / región", fr: "Cuisine / région", hi: "व्यंजन / क्षेत्र", gu: "રસોઈ / પ્રદેશ" },
  ingredients: { en: "Ingredients", es: "Ingredientes", fr: "Ingrédients", hi: "सामग्री", gu: "સામગ્રી" },
  method: { en: "Method", es: "Preparación", fr: "Préparation", hi: "विधि", gu: "રીત" },
  serves: { en: "Serves", es: "Porciones", fr: "Portions", hi: "परोसें", gu: "પીરસો" },
  shoppingList: { en: "Shopping list", es: "Lista de compra", fr: "Liste de courses", hi: "खरीदारी सूची", gu: "ખરીદી યાદી" },
  documentation: { en: "Documentation & Help", es: "Documentación y ayuda", fr: "Documentation et aide", hi: "दस्तावेज़ और मदद", gu: "દસ્તાવેજ અને મદદ" },
  mealPlanner: { en: "Meal planner", es: "Planificador de comidas", fr: "Planning des repas", hi: "भोजन योजना", gu: "ભોજન યોજના" },
};
export function t(lang: Lang, key: string): string {
  return STRINGS[key]?.[lang] ?? STRINGS[key]?.en ?? key;
}
const LANG_KEY = "rb-lang";
export function loadLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return LANGUAGES.some((l) => l.id === v) ? (v as Lang) : "en";
  } catch { return "en"; }
}
export function saveLang(lang: Lang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* private mode */ }
}
