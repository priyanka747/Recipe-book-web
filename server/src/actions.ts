import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gt, or, sql } from "drizzle-orm";
import * as schema from "./schema";
import { dispatchApiV1, API_PLANS, API_SCOPES, type ApiPlan } from "./api";
import { billingConfig, entitlementsFor, isPremiumActive, type BillingEnv } from "./billing";

/* ---------- crypto helpers ---------- */
const enc = new TextEncoder();
function toHex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf as ArrayBuffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex(bytes: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}
// OWASP-recommended for PBKDF2-HMAC-SHA256. Cloudflare Workers WebCrypto
// caps PBKDF2 at 100,000 iterations, so the Cloudflare deployment hashes at
// that cap (stored per account, upgraded automatically where supported).
const IS_CLOUDFLARE_WORKERS =
  typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const PBKDF2_ITERATIONS = IS_CLOUDFLARE_WORKERS ? 100_000 : 600_000;
async function hashPassword(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(bits);
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
/** Rate limit: too many recent attempts of one kind for one email. */
async function rateLimited(ctx: Ctx, email: string, kind: string, max: number, windowMs: number): Promise<boolean> {
  const rows = await ctx.db<typeof schema>().select({ n: sql<number>`count(*)` }).from(schema.authAttempts)
    .where(and(eq(schema.authAttempts.email, email), eq(schema.authAttempts.kind, kind), gt(schema.authAttempts.createdAt, new Date(Date.now() - windowMs))));
  return (rows[0]?.n ?? 0) >= max;
}
async function recordAttempt(ctx: Ctx, email: string, kind: string): Promise<void> {
  await ctx.db<typeof schema>().insert(schema.authAttempts).values({ email, kind });
}
async function makeAccountToken(ctx: Ctx, accountId: number, kind: string, ttlMs: number): Promise<string> {
  const token = randomHex(32);
  await ctx.db<typeof schema>().insert(schema.accountTokens).values({
    accountId, kind, tokenHash: await sha256(token), expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}
function recoveryCode(): string {
  const raw = randomHex(8).toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

type Account = typeof schema.accounts.$inferSelect;

async function accountForToken(ctx: Ctx, token: string | undefined): Promise<Account | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const hash = await sha256(token);
  const [session] = await db.select().from(schema.sessions).where(eq(schema.sessions.tokenHash, hash)).limit(1);
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, session.accountId)).limit(1);
  return account ?? null;
}

async function requireAccount(ctx: Ctx, token: string): Promise<Account> {
  const account = await accountForToken(ctx, token);
  if (!account) throw new Error("Please sign in again — your session has ended.");
  return account;
}

async function startSession(ctx: Ctx, accountId: number): Promise<string> {
  const token = randomHex(32);
  await ctx.db<typeof schema>().insert(schema.sessions).values({
    accountId,
    tokenHash: await sha256(token),
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
  });
  return token;
}

const accountShape = z.object({
  id: z.number(), name: z.string(), email: z.string(), isAdmin: z.boolean(), isTester: z.boolean(),
  plan: z.string(), emailVerified: z.boolean(), personalization: z.boolean(),
  subscriptionStatus: z.string(), premiumUntil: z.string().nullable(), cancelAtPeriodEnd: z.boolean(),
});
type SubscriptionRow = typeof schema.subscriptions.$inferSelect;
const publicAccount = (a: Account, sub?: SubscriptionRow | null) => {
  const premium = a.isAdmin === 1 || (sub ? isPremiumActive(sub) : a.plan === "premium");
  const until = sub?.status === "trialing" ? sub.trialEnd
    : sub?.status === "past_due" || sub?.status === "grace" ? sub.graceUntil
    : sub?.currentPeriodEnd;
  return {
    id: a.id, name: a.name, email: a.email, isAdmin: a.isAdmin === 1, isTester: a.isTester === 1,
    plan: premium ? "premium" : "free", emailVerified: a.emailVerified === 1,
    personalization: a.personalization === 1,
    subscriptionStatus: sub?.status ?? (a.plan === "premium" ? "admin_grant" : "none"),
    premiumUntil: premium && until ? until.toISOString() : null,
    cancelAtPeriodEnd: sub?.cancelAtPeriodEnd === 1,
  };
};
async function subscriptionFor(ctx: Ctx, accountId: number): Promise<SubscriptionRow | null> {
  const [row] = await ctx.db<typeof schema>().select().from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, accountId)).limit(1);
  return row ?? null;
}
/** Feature gates live in the controllers, never only in the UI. */
async function entitlements(ctx: Ctx, account: Account) {
  return entitlementsFor(account, await subscriptionFor(ctx, account.id));
}
/** Billing env is injected by the Cloudflare worker; absent in other hosts,
 *  where payments simply stay disabled (no charges, ever, by default). */
function billingEnv(ctx: Ctx): BillingEnv | undefined {
  return (ctx as unknown as { env?: BillingEnv }).env;
}

const recipeData = z.object({
  title: z.string().trim().min(1).max(120),
  cuisine: z.string().trim().max(60).default(""),
  course: z.string().trim().min(1).max(40),
  dishType: z.string().trim().max(40).default(""),
  region: z.string().trim().max(60).default("Global"),
  time: z.number().int().min(0).max(10000).default(30),
  serves: z.number().int().min(1).max(100).default(4),
  level: z.string().trim().max(20).default("Easy"),
  diet: z.enum(["veg", "nonveg"]),
  og: z.boolean(),
  egg: z.boolean(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be a hex value.").default("#d64533"),
  dietary: z.array(z.string().max(40)).max(60).default([]),
  keywords: z.string().trim().max(300).default(""),
  photo: z.string().max(450000).default(""),
  desc: z.string().trim().max(600).default(""),
  ing: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        label: z.string().trim().min(1).max(80),
        qty: z.number().min(0).max(100000),
        unit: z.string().trim().max(40).default(""),
      }),
    )
    .min(1)
    .max(60),
  steps: z.array(z.string().trim().min(1).max(1000)).min(1).max(40),
  tip: z.string().trim().max(400).default(""),
  sourceCredit: z.string().trim().max(300).default(""),
  copyrightAttested: z.boolean().default(false),
  // Copyright check (before adding): rights declaration, photo rights, and
  // the server-stamped check result. Defaults keep older saved recipes valid.
  rightsBasis: z.enum(["original", "family-traditional", "adapted-permission", "public-domain", "remix-credit", "undeclared"]).default("undeclared"),
  photoRightsAttested: z.boolean().default(false),
  copyrightCheck: z.object({
    status: z.string().max(20), similarity: z.number().min(0).max(1),
    closestTitle: z.string().max(160), checkedAt: z.string().max(40),
  }).nullable().default(null),
  tested: z.enum(["untested", "self-tested"]).default("untested"),
  equipment: z.array(z.string().max(30)).max(8).default([]),
  spice: z.enum(["none", "mild", "medium", "hot"]).default("mild"),
  budget: z.enum(["budget", "everyday", "splurge"]).default("everyday"),
  costPerServing: z.number().min(0).max(1000).default(0),
  // Connected recipes: resting/fermentation minutes, linked component recipe
  // refs ("lib:<slug>" or "user:<id>"), and creator serving suggestions.
  restMinutes: z.number().int().min(0).max(10080).default(0),
  components: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  servingSuggestions: z.string().trim().max(1000).default(""),
});

const userRecipeShape = z.object({
  id: z.number(),
  ownerId: z.number(),
  ownerName: z.string(),
  mine: z.boolean(),
  visibility: z.enum(["public", "private"]),
  data: recipeData,
  updatedAt: z.string(),
});

const shoppingShape = z.object({
  ingredientId: z.string(),
  label: z.string(),
  note: z.string(),
  done: z.boolean(),
});

async function customIngredientList(ctx: Ctx, account: Account | null) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.customIngredients).orderBy(asc(schema.customIngredients.id));
  const names = new Map((await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)).map((a) => [a.id, a.name]));
  return rows
    .filter((r) => r.status === "approved" || (account && r.accountId === account.id && r.status !== "deleted"))
    .map((r) => ({
      id: r.id, ingredientId: r.slug, name: r.name, category: r.category, subcategory: r.subcategory,
      region: r.region, unitType: r.unitType,
      aliases: (() => { try { return JSON.parse(r.aliases) as string[]; } catch { return []; } })(),
      flags: (() => { try { return JSON.parse(r.flags) as Record<string, string>; } catch { return {}; } })(),
      status: r.status, mergedInto: r.mergedInto,
      canonicalName: r.canonicalName || r.name,
      synonyms: (() => { try { return JSON.parse(r.synonyms) as string[]; } catch { return []; } })(),
      tier1: r.tier1, tier2: r.tier2, pantryStapleTier: r.pantryStapleTier,
      dietaryFlags: (() => { try { return JSON.parse(r.dietaryFlags) as string[]; } catch { return []; } })(),
      substitutionGroupId: r.substitutionGroupId, defaultUnitType: r.defaultUnitType,
      mine: account?.id === r.accountId, ownerName: names.get(r.accountId) ?? "A cook",
    }));
}


/* ---------- copyright check (runs before a recipe is added) ----------
   Mirrors client/src/models/copyright.ts: rights declaration + source
   credit + photo rights, plus a near-verbatim scan of the written text
   (description/method/tip) against other cooks' public recipes. The
   client additionally scans against the built-in library. */
function textShingles(desc: string, steps: string[], tip: string): Set<string> {
  const words = [desc, ...steps, tip].join(" ").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean);
  const out = new Set<string>();
  if (words.length < 8) { if (words.length) out.add(words.join(" ")); return out; }
  for (let i = 0; i + 8 <= words.length; i++) out.add(words.slice(i, i + 8).join(" "));
  return out;
}
function textSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const shingle of a) if (b.has(shingle)) shared++;
  return shared / Math.min(a.size, b.size);
}
type RecipeData = z.infer<typeof recipeData>;
async function copyrightGate(
  ctx: Ctx, account: Account, visibility: "public" | "private",
  data: RecipeData, excludeId: number | undefined,
): Promise<{ status: string; similarity: number; closestTitle: string; checkedAt: string }> {
  if (data.rightsBasis === "undeclared") {
    throw new Error("Copyright check: please declare where this recipe comes from (your own, family/traditional, adapted with credit, public domain, or a credited remix) before adding it.");
  }
  if (["adapted-permission", "public-domain", "remix-credit"].includes(data.rightsBasis) && !data.sourceCredit.trim()) {
    throw new Error("Copyright check: adapted, public-domain and remix recipes need a source credit naming where they came from.");
  }
  const privateRemix = data.rightsBasis === "remix-credit" && visibility === "private";
  if (!data.copyrightAttested && !privateRemix) {
    throw new Error(visibility === "public"
      ? "Copyright check: to publish, confirm the recipe is written in your own words or you have permission to share it, with credit where due."
      : "Copyright check: confirm the recipe is written in your own words or you have permission to share it, with credit where due.");
  }
  if (data.photo && !data.photoRightsAttested) {
    throw new Error("Copyright check: please confirm the photo is yours or you have permission to use it.");
  }
  const db = ctx.db<typeof schema>();
  const publicRows = await db.select().from(schema.userRecipes)
    .where(eq(schema.userRecipes.visibility, "public"));
  const mine = textShingles(data.desc, data.steps, data.tip);
  let similarity = 0;
  let closestTitle = "";
  for (const row of publicRows) {
    if (row.accountId === account.id || row.id === excludeId) continue;
    const parsed = recipeData.safeParse(JSON.parse(row.data));
    if (!parsed.success) continue;
    const sim = textSimilarity(mine, textShingles(parsed.data.desc, parsed.data.steps, parsed.data.tip));
    if (sim > similarity) { similarity = sim; closestTitle = parsed.data.title; }
  }
  if (similarity >= 0.85 && !privateRemix) {
    throw new Error(`Copyright check: this text is ${Math.round(similarity * 100)}% word-for-word the same as “${closestTitle}”. Please rewrite the description and method in your own words${visibility === "public" ? ", or keep it private as a credited remix" : ""}.`);
  }
  return {
    status: "passed",
    similarity: Math.round(similarity * 1000) / 1000,
    closestTitle,
    checkedAt: new Date().toISOString(),
  };
}

async function namedShoppingListsFor(ctx: Ctx, accountId: number) {
  const db = ctx.db<typeof schema>();
  const lists = await db.select().from(schema.shoppingLists)
    .where(eq(schema.shoppingLists.accountId, accountId)).orderBy(desc(schema.shoppingLists.updatedAt));
  const items = lists.length ? await db.select().from(schema.shoppingListItems) : [];
  return lists.map((l) => ({
    id: l.id, name: l.name, updatedAt: l.updatedAt.toISOString(),
    recipes: (() => { try { return JSON.parse(l.recipes) as { ref: string; title: string; servings: number }[]; } catch { return []; } })(),
    items: items.filter((i) => i.listId === l.id).map((i) => ({
      id: i.id, ingredientId: i.ingredientId, label: i.label,
      quantity: i.quantity, department: i.department, done: i.done === 1,
    })),
  }));
}

export const Actions = {
  signup: defineAction({
    description: "Creates a MatchMyFridge account with name, email and password, and signs the person in.",
    request: z.object({
      name: z.string().trim().min(1, "Please enter your name.").max(80),
      email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
      password: z.string().min(8, "Password needs at least 8 characters.").max(200),
    }),
    response: z.object({ token: z.string(), account: accountShape, recoveryCode: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (await rateLimited(ctx, args.email, "signup", 5, 60 * 60 * 1000)) {
        throw new Error("Too many sign-up attempts for this email. Please wait a while and try again.");
      }
      await recordAttempt(ctx, args.email, "signup");
      const [existing] = await db.select().from(schema.accounts).where(eq(schema.accounts.email, args.email)).limit(1);
      if (existing) throw new Error("We couldn't create an account with those details. Try signing in, or use a different email.");
      const salt = randomHex(16);
      const code = recoveryCode();
      const [account] = await db
        .insert(schema.accounts)
        .values({ name: args.name, email: args.email, passwordSalt: salt, passwordHash: await hashPassword(args.password, salt), passwordIterations: PBKDF2_ITERATIONS, recoveryHash: await sha256(code) })
        .returning();
      if (!account) throw new Error("Could not create your account. Please try again.");
      // Email-verification token is ready for the mail service; see docs.
      await makeAccountToken(ctx, account.id, "verify-email", 1000 * 60 * 60 * 24 * 3);
      const token = await startSession(ctx, account.id);
      ctx.invalidateQueries();
      return { token, account: publicAccount(account), recoveryCode: code };
    },
  }),

  signin: defineAction({
    description: "Signs a person in with their email and password.",
    request: z.object({
      email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
      password: z.string().min(1, "Please enter your password.").max(200),
    }),
    response: z.object({ token: z.string(), account: accountShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (await rateLimited(ctx, args.email, "signin-fail", 10, 15 * 60 * 1000)) {
        throw new Error("Too many failed sign-in attempts. Please wait 15 minutes and try again, or reset your password with your recovery code.");
      }
      const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.email, args.email)).limit(1);
      // Always run the hash so unknown emails take the same time as wrong passwords.
      const candidate = await hashPassword(args.password, account?.passwordSalt ?? "0000000000000000", account?.passwordIterations ?? PBKDF2_ITERATIONS);
      if (!account || !safeEqual(candidate, account.passwordHash)) {
        await recordAttempt(ctx, args.email, "signin-fail");
        throw new Error("Email or password doesn't match. Please check and try again.");
      }
      // Transparently upgrade older password hashes to current strength.
      if (account.passwordIterations < PBKDF2_ITERATIONS) {
        const salt = randomHex(16);
        await db.update(schema.accounts).set({ passwordSalt: salt, passwordHash: await hashPassword(args.password, salt), passwordIterations: PBKDF2_ITERATIONS }).where(eq(schema.accounts.id, account.id));
      }
      const token = await startSession(ctx, account.id);
      ctx.invalidateQueries();
      return { token, account: publicAccount(account) };
    },
  }),

  signout: defineAction({
    description: "Signs the current session out.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().delete(schema.sessions).where(eq(schema.sessions.tokenHash, await sha256(args.token)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getState: defineAction({
    description:
      "Returns the signed-in account (if any), their inventory, shopping list and saved recipes, plus every user-created recipe they may see: all public ones and their own private ones.",
    request: z.object({ token: z.string().max(200).optional() }),
    response: z.object({
      account: accountShape.nullable(),
      inventory: z.array(z.string()),
      shopping: z.array(shoppingShape),
      saved: z.array(z.string()),
      userRecipes: z.array(userRecipeShape),
      ratings: z.array(z.object({ recipeRef: z.string(), avg: z.number(), count: z.number(), myStars: z.number() })),
      collections: z.array(z.object({ id: z.number(), name: z.string(), items: z.array(z.string()) })),
      mealPlan: z.array(z.object({ id: z.number(), date: z.string(), slot: z.string(), recipeRef: z.string(), servings: z.number() })),
      namedShoppingLists: z.array(z.object({
        id: z.number(), name: z.string(), updatedAt: z.string(),
        recipes: z.array(z.object({ ref: z.string(), title: z.string(), servings: z.number() })),
        items: z.array(z.object({ id: z.number(), ingredientId: z.string(), label: z.string(), quantity: z.string(), department: z.string(), done: z.boolean() })),
      })),
      prepChecks: z.array(z.object({ weekStart: z.string(), taskKey: z.string(), done: z.boolean() })),
      inventoryExpiry: z.record(z.string(), z.string()),
      inventoryQuantity: z.record(z.string(), z.string()),
      following: z.array(z.number()),
      recFeedback: z.array(z.object({ recipeRef: z.string(), signal: z.string() })),
      customIngredients: z.array(z.object({
        id: z.number(), ingredientId: z.string(), name: z.string(), category: z.string(),
        subcategory: z.string(), region: z.string(), unitType: z.string(),
        aliases: z.array(z.string()), flags: z.record(z.string(), z.string()),
        status: z.string(), mergedInto: z.string(), mine: z.boolean(), ownerName: z.string(),
        canonicalName: z.string(), synonyms: z.array(z.string()),
        tier1: z.string(), tier2: z.string(), pantryStapleTier: z.number(),
        dietaryFlags: z.array(z.string()), substitutionGroupId: z.string(),
        defaultUnitType: z.string(),
      })),
      household: z.object({
        id: z.number(), name: z.string(), inviteCode: z.string(), role: z.string(),
        members: z.array(z.object({ id: z.number(), name: z.string(), role: z.string() })),
        pantry: z.array(z.object({ ingredientId: z.string(), memberName: z.string(), quantity: z.string(), expiresAt: z.string() })),
        shopping: z.array(z.object({ id: z.number(), ingredientId: z.string(), label: z.string(), note: z.string(), done: z.boolean() })),
      }).nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const account = await accountForToken(ctx, args.token);
      // Visibility is enforced here: public recipes for everyone, private only for their owner.
      const rows = account
        ? await db
            .select()
            .from(schema.userRecipes)
            .where(or(eq(schema.userRecipes.visibility, "public"), eq(schema.userRecipes.accountId, account.id)))
            .orderBy(desc(schema.userRecipes.updatedAt))
        : await db
            .select()
            .from(schema.userRecipes)
            .where(eq(schema.userRecipes.visibility, "public"))
            .orderBy(desc(schema.userRecipes.updatedAt));
      const owners = new Map<number, string>();
      if (rows.length) {
        for (const a of await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)) {
          owners.set(a.id, a.name);
        }
      }
      const userRecipes = rows.flatMap((row) => {
        const parsed = recipeData.safeParse(JSON.parse(row.data));
        if (!parsed.success) return [];
        return [
          {
            id: row.id,
            ownerId: row.accountId,
            ownerName: owners.get(row.accountId) ?? "A cook",
            mine: account?.id === row.accountId,
            visibility: row.visibility,
            data: parsed.data,
            updatedAt: row.updatedAt.toISOString(),
          },
        ];
      });
      const ratingRows = await db.select({
        recipeRef: schema.ratings.recipeRef,
        avg: sql<number>`avg(${schema.ratings.stars})`,
        count: sql<number>`count(*)`,
      }).from(schema.ratings).groupBy(schema.ratings.recipeRef);
      const myRatings = account ? await db.select().from(schema.ratings).where(eq(schema.ratings.accountId, account.id)) : [];
      const myStars = new Map(myRatings.map((r) => [r.recipeRef, r.stars]));
      const ratings = ratingRows.map((r) => ({ recipeRef: r.recipeRef, avg: Math.round((r.avg ?? 0) * 10) / 10, count: r.count, myStars: myStars.get(r.recipeRef) ?? 0 }));
      if (!account) return { account: null, inventory: [], shopping: [], saved: [], userRecipes, ratings, collections: [], mealPlan: [], namedShoppingLists: [], prepChecks: [], inventoryExpiry: {}, inventoryQuantity: {}, following: [], recFeedback: [], household: null, customIngredients: await customIngredientList(ctx, null) };
      const inv = await db.select().from(schema.inventory).where(eq(schema.inventory.accountId, account.id));
      const shop = await db
        .select()
        .from(schema.shoppingItems)
        .where(eq(schema.shoppingItems.accountId, account.id))
        .orderBy(asc(schema.shoppingItems.done), asc(schema.shoppingItems.id));
      const saved = await db.select().from(schema.savedRecipes).where(eq(schema.savedRecipes.accountId, account.id));
      const cols = await db.select().from(schema.collections).where(eq(schema.collections.accountId, account.id)).orderBy(asc(schema.collections.id));
      const colItems = cols.length ? await db.select().from(schema.collectionItems) : [];
      const plan = await db.select().from(schema.mealPlan).where(eq(schema.mealPlan.accountId, account.id)).orderBy(asc(schema.mealPlan.date));
      const followRows = await db.select().from(schema.follows).where(eq(schema.follows.followerId, account.id));
      // Household sharing: only members can see the shared pantry/shopping.
      let household = null;
      const [membership] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (membership) {
        const [hh] = await db.select().from(schema.households).where(eq(schema.households.id, membership.householdId)).limit(1);
        if (hh) {
          const memberRows = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.householdId, hh.id));
          const memberAccounts = await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts);
          const nameOf = new Map(memberAccounts.map((a) => [a.id, a.name]));
          const memberIds = memberRows.map((m) => m.accountId);
          const pantryRows = (await db.select().from(schema.inventory)).filter((r) => memberIds.includes(r.accountId));
          const hhShop = await db.select().from(schema.householdShopping).where(eq(schema.householdShopping.householdId, hh.id)).orderBy(asc(schema.householdShopping.done), asc(schema.householdShopping.id));
          household = {
            id: hh.id, name: hh.name, inviteCode: hh.inviteCode, role: membership.role,
            members: memberRows.map((m) => ({ id: m.accountId, name: nameOf.get(m.accountId) ?? "Member", role: m.role })),
            pantry: pantryRows.map((r) => ({ ingredientId: r.ingredientId, memberName: nameOf.get(r.accountId) ?? "Member", quantity: r.quantity, expiresAt: r.expiresAt ?? "" })),
            shopping: hhShop.map((r) => ({ id: r.id, ingredientId: r.ingredientId, label: r.label, note: r.note, done: r.done === 1 })),
          };
        }
      }
      return {
        ratings,
        collections: cols.map((c) => ({ id: c.id, name: c.name, items: colItems.filter((i) => i.collectionId === c.id).map((i) => i.recipeRef) })),
        mealPlan: plan.map((m) => ({ id: m.id, date: m.date, slot: m.slot, recipeRef: m.recipeRef, servings: m.servings })),
        namedShoppingLists: await namedShoppingListsFor(ctx, account.id),
        prepChecks: (await db.select().from(schema.prepChecks).where(eq(schema.prepChecks.accountId, account.id)))
          .map((c) => ({ weekStart: c.weekStart, taskKey: c.taskKey, done: c.done === 1 })),
        inventoryExpiry: Object.fromEntries(inv.filter((r) => r.expiresAt).map((r) => [r.ingredientId, r.expiresAt as string])),
        inventoryQuantity: Object.fromEntries(inv.filter((r) => r.quantity).map((r) => [r.ingredientId, r.quantity])),
        following: followRows.map((f) => f.creatorId),
        recFeedback: (await db.select().from(schema.recFeedback).where(eq(schema.recFeedback.accountId, account.id))).map((f) => ({ recipeRef: f.recipeRef, signal: f.signal })),
        customIngredients: await customIngredientList(ctx, account),
        household,
        account: publicAccount(account, await subscriptionFor(ctx, account.id)),
        inventory: inv.map((r) => r.ingredientId),
        shopping: shop.map((r) => ({ ingredientId: r.ingredientId, label: r.label, note: r.note, done: r.done === 1 })),
        saved: saved.map((r) => r.recipeRef),
        userRecipes,
      };
    },
  }),

  saveRecipe: defineAction({
    description: "Creates or updates a recipe owned by the signed-in person (public or private), after a copyright check: rights declaration, source credit, photo rights and a near-verbatim text scan.",
    request: z.object({
      token: z.string().max(200),
      id: z.number().int().positive().optional(),
      visibility: z.enum(["public", "private"]).default("private"),
      data: recipeData,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      // Copyright check BEFORE adding/updating: declaration, credit, photo
      // rights and near-verbatim scan. The result is stamped on the recipe.
      const copyrightCheck = await copyrightGate(ctx, account, args.visibility, args.data, args.id);
      const values = {
        accountId: account.id,
        visibility: args.visibility,
        title: args.data.title,
        data: JSON.stringify({ ...args.data, copyrightCheck }),
        updatedAt: new Date(),
      };
      if (args.id) {
        const [existing] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, args.id)).limit(1);
        if (!existing || existing.accountId !== account.id) throw new Error("You can only edit your own recipes.");
        // Keep the previous version so edits have a history.
        await db.insert(schema.recipeVersions).values({ recipeId: existing.id, accountId: account.id, title: existing.title, data: existing.data });
        await db.update(schema.userRecipes).set(values).where(eq(schema.userRecipes.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const mine = await db.select({ n: sql<number>`count(*)` }).from(schema.userRecipes).where(eq(schema.userRecipes.accountId, account.id));
      if ((mine[0]?.n ?? 0) >= 500) throw new Error("You've reached the limit of 500 recipes on one account.");
      const [inserted] = await db.insert(schema.userRecipes).values(values).returning();
      if (!inserted) throw new Error("Could not save your recipe. Please try again.");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteRecipe: defineAction({
    description: "Deletes a recipe owned by the signed-in person.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, args.id)).limit(1);
      if (!existing || existing.accountId !== account.id) throw new Error("You can only delete your own recipes.");
      await db.delete(schema.userRecipes).where(eq(schema.userRecipes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setInventory: defineAction({
    description: "Replaces the signed-in person's have-it ingredient inventory with the given ingredient ids.",
    request: z.object({ token: z.string().max(200), ingredientIds: z.array(z.string().max(80)).max(2000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.ingredientIds)];
      await db.delete(schema.inventory).where(eq(schema.inventory.accountId, account.id));
      if (ids.length) {
        await db.insert(schema.inventory).values(ids.map((ingredientId) => ({ accountId: account.id, ingredientId })));
      }
      // Anything now in the inventory no longer needs buying.
      for (const ingredientId of ids) {
        await db
          .delete(schema.shoppingItems)
          .where(and(eq(schema.shoppingItems.accountId, account.id), eq(schema.shoppingItems.ingredientId, ingredientId)));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addShopping: defineAction({
    description: "Adds ingredients to the signed-in person's shopping list, skipping ones already on it.",
    request: z.object({
      token: z.string().max(200),
      items: z
        .array(z.object({ ingredientId: z.string().max(80), label: z.string().max(80), note: z.string().max(160).default("") }))
        .min(1)
        .max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.shoppingItems).where(eq(schema.shoppingItems.accountId, account.id));
      const have = new Set(existing.map((r) => r.ingredientId));
      const fresh = args.items.filter((i) => !have.has(i.ingredientId));
      if (fresh.length) {
        await db.insert(schema.shoppingItems).values(
          fresh.map((i) => ({ accountId: account.id, ingredientId: i.ingredientId, label: i.label, note: i.note })),
        );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateShopping: defineAction({
    description: "Marks a shopping-list item done/not done, removes one item, or clears done/all items.",
    request: z.object({
      token: z.string().max(200),
      ingredientId: z.string().max(80).optional(),
      done: z.boolean().optional(),
      remove: z.boolean().optional(),
      clear: z.enum(["done", "all"]).optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (args.clear === "all") {
        await db.delete(schema.shoppingItems).where(eq(schema.shoppingItems.accountId, account.id));
      } else if (args.clear === "done") {
        await db
          .delete(schema.shoppingItems)
          .where(and(eq(schema.shoppingItems.accountId, account.id), eq(schema.shoppingItems.done, 1)));
      } else if (args.ingredientId && args.remove) {
        await db
          .delete(schema.shoppingItems)
          .where(and(eq(schema.shoppingItems.accountId, account.id), eq(schema.shoppingItems.ingredientId, args.ingredientId)));
      } else if (args.ingredientId && args.done !== undefined) {
        await db
          .update(schema.shoppingItems)
          .set({ done: args.done ? 1 : 0 })
          .where(and(eq(schema.shoppingItems.accountId, account.id), eq(schema.shoppingItems.ingredientId, args.ingredientId)));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleSaved: defineAction({
    description: "Saves or unsaves a recipe (library or user-created) to the signed-in person's account.",
    request: z.object({ token: z.string().max(200), recipeRef: z.string().max(120), saved: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (args.saved && args.recipeRef.startsWith("user:")) {
        const id = Number(args.recipeRef.slice(5));
        const [target] = Number.isInteger(id)
          ? await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, id)).limit(1)
          : [];
        if (!target || (target.visibility !== "public" && target.accountId !== account.id)) {
          throw new Error("That recipe isn't available to save.");
        }
      }
      if (args.saved) {
        const [existing] = await db
          .select()
          .from(schema.savedRecipes)
          .where(and(eq(schema.savedRecipes.accountId, account.id), eq(schema.savedRecipes.recipeRef, args.recipeRef)))
          .limit(1);
        if (!existing) await db.insert(schema.savedRecipes).values({ accountId: account.id, recipeRef: args.recipeRef });
      } else {
        await db
          .delete(schema.savedRecipes)
          .where(and(eq(schema.savedRecipes.accountId, account.id), eq(schema.savedRecipes.recipeRef, args.recipeRef)));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  /* ---------- password reset / email verification ---------- */
  requestPasswordReset: defineAction({
    description: "Starts a password reset: creates a single-use reset token for the email service to send (response is identical whether or not the account exists).",
    request: z.object({ email: z.string().trim().toLowerCase().email().max(160) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!(await rateLimited(ctx, args.email, "reset", 5, 60 * 60 * 1000))) {
        await recordAttempt(ctx, args.email, "reset");
        const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.email, args.email)).limit(1);
        if (account) {
          // Token is stored hashed and single-use. Delivery needs a configured
          // email service (see Documentation); the recovery code given at
          // sign-up resets the password today without email.
          await makeAccountToken(ctx, account.id, "password-reset", 1000 * 60 * 60);
        }
      }
      return { ok: true, message: "If an account exists for that email, a reset link will be sent once email delivery is configured. You can also reset now with your recovery code." };
    },
  }),

  resetPasswordWithRecovery: defineAction({
    description: "Resets the password using the recovery code shown at sign-up; issues a fresh recovery code and signs out all sessions.",
    request: z.object({
      email: z.string().trim().toLowerCase().email().max(160),
      recoveryCode: z.string().trim().min(8).max(40),
      newPassword: z.string().min(8, "Password needs at least 8 characters.").max(200),
    }),
    response: z.object({ ok: z.boolean(), recoveryCode: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (await rateLimited(ctx, args.email, "recovery-fail", 10, 60 * 60 * 1000)) {
        throw new Error("Too many recovery attempts. Please wait an hour and try again.");
      }
      const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.email, args.email)).limit(1);
      const codeHash = await sha256(args.recoveryCode.toUpperCase());
      if (!account?.recoveryHash || !safeEqual(codeHash, account.recoveryHash)) {
        await recordAttempt(ctx, args.email, "recovery-fail");
        throw new Error("That email and recovery code don't match.");
      }
      const salt = randomHex(16);
      const code = recoveryCode();
      await db.update(schema.accounts).set({
        passwordSalt: salt,
        passwordHash: await hashPassword(args.newPassword, salt),
        passwordIterations: PBKDF2_ITERATIONS,
        recoveryHash: await sha256(code),
      }).where(eq(schema.accounts.id, account.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.accountId, account.id));
      ctx.invalidateQueries();
      return { ok: true, recoveryCode: code };
    },
  }),

  resetPasswordWithToken: defineAction({
    description: "Completes an emailed password reset using its single-use token.",
    request: z.object({ token: z.string().min(20).max(200), newPassword: z.string().min(8).max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.accountTokens)
        .where(and(eq(schema.accountTokens.tokenHash, await sha256(args.token)), eq(schema.accountTokens.kind, "password-reset"))).limit(1);
      if (!row || row.used === 1 || row.expiresAt.getTime() < Date.now()) throw new Error("That reset link is invalid or has expired. Request a new one.");
      const salt = randomHex(16);
      await db.update(schema.accounts).set({ passwordSalt: salt, passwordHash: await hashPassword(args.newPassword, salt), passwordIterations: PBKDF2_ITERATIONS }).where(eq(schema.accounts.id, row.accountId));
      await db.update(schema.accountTokens).set({ used: 1 }).where(eq(schema.accountTokens.id, row.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.accountId, row.accountId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestEmailVerification: defineAction({
    description: "Creates a fresh email-verification token for the signed-in account (sent by the email service once configured).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.emailVerified === 1) return { ok: true, message: "Your email is already verified." };
      await makeAccountToken(ctx, account.id, "verify-email", 1000 * 60 * 60 * 24 * 3);
      return { ok: true, message: "Verification email queued. Email delivery needs a configured mail service — see Documentation." };
    },
  }),

  verifyEmail: defineAction({
    description: "Verifies an email address using the token from the verification email.",
    request: z.object({ token: z.string().min(20).max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.accountTokens)
        .where(and(eq(schema.accountTokens.tokenHash, await sha256(args.token)), eq(schema.accountTokens.kind, "verify-email"))).limit(1);
      if (!row || row.used === 1 || row.expiresAt.getTime() < Date.now()) throw new Error("That verification link is invalid or has expired.");
      await db.update(schema.accounts).set({ emailVerified: 1 }).where(eq(schema.accounts.id, row.accountId));
      await db.update(schema.accountTokens).set({ used: 1 }).where(eq(schema.accountTokens.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  changePassword: defineAction({
    description: "Changes the signed-in person's password after checking the current one; signs out other sessions.",
    request: z.object({ token: z.string().max(200), currentPassword: z.string().min(1).max(200), newPassword: z.string().min(8, "Password needs at least 8 characters.").max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const candidate = await hashPassword(args.currentPassword, account.passwordSalt, account.passwordIterations);
      if (!safeEqual(candidate, account.passwordHash)) throw new Error("Your current password doesn't match.");
      const db = ctx.db<typeof schema>();
      const salt = randomHex(16);
      await db.update(schema.accounts).set({ passwordSalt: salt, passwordHash: await hashPassword(args.newPassword, salt), passwordIterations: PBKDF2_ITERATIONS }).where(eq(schema.accounts.id, account.id));
      // Sign out every other session; keep this one.
      const currentHash = await sha256(args.token);
      const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.accountId, account.id));
      for (const sess of sessions) {
        if (sess.tokenHash !== currentHash) await db.delete(schema.sessions).where(eq(schema.sessions.id, sess.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  exportData: defineAction({
    description: "Exports everything belonging to the signed-in account as JSON (recipes, inventory, shopping, saved, ratings, collections, meal plan).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ json: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [recipes, inventory, shopping, saved, myRatings, cols, plan] = await Promise.all([
        db.select().from(schema.userRecipes).where(eq(schema.userRecipes.accountId, account.id)),
        db.select().from(schema.inventory).where(eq(schema.inventory.accountId, account.id)),
        db.select().from(schema.shoppingItems).where(eq(schema.shoppingItems.accountId, account.id)),
        db.select().from(schema.savedRecipes).where(eq(schema.savedRecipes.accountId, account.id)),
        db.select().from(schema.ratings).where(eq(schema.ratings.accountId, account.id)),
        db.select().from(schema.collections).where(eq(schema.collections.accountId, account.id)),
        db.select().from(schema.mealPlan).where(eq(schema.mealPlan.accountId, account.id)),
      ]);
      const colItems = cols.length ? await db.select().from(schema.collectionItems) : [];
      return {
        json: JSON.stringify({
          exportedAt: new Date().toISOString(),
          account: { name: account.name, email: account.email, emailVerified: account.emailVerified === 1 },
          recipes: recipes.map((r) => ({ id: r.id, visibility: r.visibility, updatedAt: r.updatedAt.toISOString(), data: JSON.parse(r.data) as unknown })),
          inventory: inventory.map((i) => ({ ingredientId: i.ingredientId, expiresAt: i.expiresAt })),
          shoppingList: shopping.map((i) => ({ ingredientId: i.ingredientId, label: i.label, note: i.note, done: i.done === 1 })),
          savedRecipes: saved.map((i) => i.recipeRef),
          ratings: myRatings.map((r) => ({ recipeRef: r.recipeRef, stars: r.stars, review: r.review })),
          collections: cols.map((c) => ({ name: c.name, items: colItems.filter((i) => i.collectionId === c.id).map((i) => i.recipeRef) })),
          mealPlan: plan.map((m) => ({ date: m.date, slot: m.slot, recipeRef: m.recipeRef })),
        }, null, 2),
      };
    },
  }),

  deleteAccount: defineAction({
    description: "Permanently deletes the signed-in account and all of its data after password confirmation.",
    request: z.object({ token: z.string().max(200), password: z.string().min(1).max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const candidate = await hashPassword(args.password, account.passwordSalt, account.passwordIterations);
      if (!safeEqual(candidate, account.passwordHash)) throw new Error("Your password doesn't match, so nothing was deleted.");
      const db = ctx.db<typeof schema>();
      const cols = await db.select().from(schema.collections).where(eq(schema.collections.accountId, account.id));
      for (const c of cols) await db.delete(schema.collectionItems).where(eq(schema.collectionItems.collectionId, c.id));
      await db.delete(schema.collections).where(eq(schema.collections.accountId, account.id));
      await db.delete(schema.mealPlan).where(eq(schema.mealPlan.accountId, account.id));
      await db.delete(schema.ratings).where(eq(schema.ratings.accountId, account.id));
      await db.delete(schema.reports).where(eq(schema.reports.accountId, account.id));
      await db.delete(schema.savedRecipes).where(eq(schema.savedRecipes.accountId, account.id));
      await db.delete(schema.shoppingItems).where(eq(schema.shoppingItems.accountId, account.id));
      await db.delete(schema.inventory).where(eq(schema.inventory.accountId, account.id));
      await db.delete(schema.userRecipes).where(eq(schema.userRecipes.accountId, account.id));
      await db.delete(schema.accountTokens).where(eq(schema.accountTokens.accountId, account.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.accountId, account.id));
      await db.delete(schema.subscriptions).where(eq(schema.subscriptions.accountId, account.id));
      for (const l of await db.select().from(schema.shoppingLists).where(eq(schema.shoppingLists.accountId, account.id))) {
        await db.delete(schema.shoppingListItems).where(eq(schema.shoppingListItems.listId, l.id));
      }
      await db.delete(schema.shoppingLists).where(eq(schema.shoppingLists.accountId, account.id));
      await db.delete(schema.prepChecks).where(eq(schema.prepChecks.accountId, account.id));
      await db.delete(schema.accounts).where(eq(schema.accounts.id, account.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  /* ---------- ratings, reviews, reports ---------- */
  rateRecipe: defineAction({
    description: "Rates a library or public recipe 1–5 stars with an optional written review.",
    request: z.object({ token: z.string().max(200), recipeRef: z.string().max(120), stars: z.number().int().min(1).max(5), review: z.string().trim().max(1000).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (args.recipeRef.startsWith("user:")) {
        const id = Number(args.recipeRef.slice(5));
        const [target] = Number.isInteger(id) ? await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, id)).limit(1) : [];
        if (!target || (target.visibility !== "public" && target.accountId !== account.id)) throw new Error("That recipe isn't available to rate.");
      }
      const [existing] = await db.select().from(schema.ratings)
        .where(and(eq(schema.ratings.accountId, account.id), eq(schema.ratings.recipeRef, args.recipeRef))).limit(1);
      if (existing) {
        await db.update(schema.ratings).set({ stars: args.stars, review: args.review, updatedAt: new Date() }).where(eq(schema.ratings.id, existing.id));
      } else {
        await db.insert(schema.ratings).values({ accountId: account.id, recipeRef: args.recipeRef, stars: args.stars, review: args.review });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getReviews: defineAction({
    description: "Returns written reviews for one recipe, newest first.",
    request: z.object({ recipeRef: z.string().max(120) }),
    response: z.object({ reviews: z.array(z.object({ name: z.string(), stars: z.number(), review: z.string(), updatedAt: z.string() })) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.ratings)
        .where(and(eq(schema.ratings.recipeRef, args.recipeRef)))
        .orderBy(desc(schema.ratings.updatedAt)).limit(50);
      const names = new Map<number, string>();
      for (const a of await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)) names.set(a.id, a.name);
      return { reviews: rows.filter((r) => r.review).map((r) => ({ name: names.get(r.accountId) ?? "A cook", stars: r.stars, review: r.review, updatedAt: r.updatedAt.toISOString() })) };
    },
  }),

  reportRecipe: defineAction({
    description: "Reports a public recipe for moderation. Three distinct reports automatically hide it until an admin reviews.",
    request: z.object({ token: z.string().max(200), recipeId: z.number().int().positive(), reason: z.string().trim().min(3).max(500) }),
    response: z.object({ ok: z.boolean(), hidden: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [target] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, args.recipeId)).limit(1);
      if (!target || target.visibility !== "public") throw new Error("Only public recipes can be reported.");
      if (target.accountId === account.id) throw new Error("You can't report your own recipe — you can make it private or delete it instead.");
      const [dupe] = await db.select().from(schema.reports)
        .where(and(eq(schema.reports.accountId, account.id), eq(schema.reports.recipeId, args.recipeId), eq(schema.reports.status, "open"))).limit(1);
      if (!dupe) await db.insert(schema.reports).values({ accountId: account.id, recipeId: args.recipeId, reason: args.reason });
      const open = await db.select({ n: sql<number>`count(distinct ${schema.reports.accountId})` }).from(schema.reports)
        .where(and(eq(schema.reports.recipeId, args.recipeId), eq(schema.reports.status, "open")));
      let hidden = false;
      if ((open[0]?.n ?? 0) >= 3) {
        await db.update(schema.userRecipes).set({ visibility: "private" }).where(eq(schema.userRecipes.id, args.recipeId));
        hidden = true;
      }
      ctx.invalidateQueries();
      return { ok: true, hidden };
    },
  }),

  adminListReports: defineAction({
    description: "Admin only: lists open moderation reports with the reported recipe titles.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ reports: z.array(z.object({ id: z.number(), recipeId: z.number(), title: z.string(), reason: z.string(), status: z.string(), createdAt: z.string() })) }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.reports).orderBy(desc(schema.reports.createdAt)).limit(100);
      const titles = new Map<number, string>();
      for (const r of await db.select({ id: schema.userRecipes.id, title: schema.userRecipes.title }).from(schema.userRecipes)) titles.set(r.id, r.title);
      return { reports: rows.map((r) => ({ id: r.id, recipeId: r.recipeId, title: titles.get(r.recipeId) ?? "(deleted recipe)", reason: r.reason, status: r.status, createdAt: r.createdAt.toISOString() })) };
    },
  }),

  adminResolveReport: defineAction({
    description: "Admin only: resolves a report by dismissing it, hiding the recipe, or deleting the recipe.",
    request: z.object({ token: z.string().max(200), reportId: z.number().int().positive(), action: z.enum(["dismiss", "hide", "delete"]) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const [report] = await db.select().from(schema.reports).where(eq(schema.reports.id, args.reportId)).limit(1);
      if (!report) throw new Error("That report no longer exists.");
      if (args.action === "hide") await db.update(schema.userRecipes).set({ visibility: "private" }).where(eq(schema.userRecipes.id, report.recipeId));
      if (args.action === "delete") await db.delete(schema.userRecipes).where(eq(schema.userRecipes.id, report.recipeId));
      await db.update(schema.reports).set({ status: `resolved-${args.action}` }).where(eq(schema.reports.recipeId, report.recipeId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminBackup: defineAction({
    description: "Admin only: exports a backup of app data (public recipes, counts, reports) without any password material.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ json: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const [recipes, accounts, reports] = await Promise.all([
        db.select().from(schema.userRecipes),
        db.select({ id: schema.accounts.id, name: schema.accounts.name, email: schema.accounts.email }).from(schema.accounts),
        db.select().from(schema.reports),
      ]);
      return { json: JSON.stringify({ exportedAt: new Date().toISOString(), accounts, recipes: recipes.map((r) => ({ id: r.id, accountId: r.accountId, visibility: r.visibility, data: JSON.parse(r.data) as unknown })), reports }, null, 2) };
    },
  }),

  /* ---------- collections, meal plan, expiry, analytics ---------- */
  createCollection: defineAction({
    description: "Creates a named recipe collection for the signed-in person.",
    request: z.object({ token: z.string().max(200), name: z.string().trim().min(1).max(60) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const cols = await db.select({ n: sql<number>`count(*)` }).from(schema.collections).where(eq(schema.collections.accountId, account.id));
      const limit = (await entitlements(ctx, account)).maxCollections;
      if ((cols[0]?.n ?? 0) >= limit) {
        throw new Error(limit >= 50
          ? "Collection limit reached (50)."
          : `Free accounts can have ${limit} collections. Premium raises this to 50 — see Your plan on the Account tab.`);
      }
      const [row] = await db.insert(schema.collections).values({ accountId: account.id, name: args.name }).returning();
      if (!row) throw new Error("Could not create that collection.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteCollection: defineAction({
    description: "Deletes one of the signed-in person's collections.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [col] = await db.select().from(schema.collections).where(eq(schema.collections.id, args.id)).limit(1);
      if (!col || col.accountId !== account.id) throw new Error("You can only delete your own collections.");
      await db.delete(schema.collectionItems).where(eq(schema.collectionItems.collectionId, args.id));
      await db.delete(schema.collections).where(eq(schema.collections.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateCollectionItem: defineAction({
    description: "Adds or removes a recipe in one of the signed-in person's collections.",
    request: z.object({ token: z.string().max(200), collectionId: z.number().int().positive(), recipeRef: z.string().max(120), add: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [col] = await db.select().from(schema.collections).where(eq(schema.collections.id, args.collectionId)).limit(1);
      if (!col || col.accountId !== account.id) throw new Error("You can only edit your own collections.");
      if (args.add) {
        const [dupe] = await db.select().from(schema.collectionItems)
          .where(and(eq(schema.collectionItems.collectionId, args.collectionId), eq(schema.collectionItems.recipeRef, args.recipeRef))).limit(1);
        if (!dupe) await db.insert(schema.collectionItems).values({ collectionId: args.collectionId, recipeRef: args.recipeRef });
      } else {
        await db.delete(schema.collectionItems)
          .where(and(eq(schema.collectionItems.collectionId, args.collectionId), eq(schema.collectionItems.recipeRef, args.recipeRef)));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setMealPlan: defineAction({
    description: "Plans a recipe (with servings) for a date and meal slot (breakfast, lunch, dinner or snack) in the weekly schedule.",
    request: z.object({ token: z.string().max(200), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: z.enum(["breakfast", "lunch", "dinner", "snack"]), recipeRef: z.string().max(120), servings: z.number().int().min(1).max(100).default(4) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.mealPlan)
        .where(and(eq(schema.mealPlan.accountId, account.id), eq(schema.mealPlan.date, args.date), eq(schema.mealPlan.slot, args.slot))).limit(1);
      if (existing) await db.update(schema.mealPlan).set({ recipeRef: args.recipeRef, servings: args.servings }).where(eq(schema.mealPlan.id, existing.id));
      else await db.insert(schema.mealPlan).values({ accountId: account.id, date: args.date, slot: args.slot, recipeRef: args.recipeRef, servings: args.servings });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  removeMealPlan: defineAction({
    description: "Removes one meal-plan entry belonging to the signed-in person.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.mealPlan).where(eq(schema.mealPlan.id, args.id)).limit(1);
      if (!row || row.accountId !== account.id) throw new Error("You can only remove your own meal plan entries.");
      await db.delete(schema.mealPlan).where(eq(schema.mealPlan.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setInventoryExpiry: defineAction({
    description: "Sets or clears the expiry date for an ingredient in the signed-in person's inventory.",
    request: z.object({ token: z.string().max(200), ingredientId: z.string().max(80), expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.inventory)
        .where(and(eq(schema.inventory.accountId, account.id), eq(schema.inventory.ingredientId, args.ingredientId))).limit(1);
      if (!row) throw new Error("That ingredient isn't in your inventory yet — tick it first.");
      await db.update(schema.inventory).set({ expiresAt: args.expiresAt }).where(eq(schema.inventory.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logEvent: defineAction({
    description: "Records a privacy-respecting aggregate analytics event (kind and label only, no account or personal data).",
    request: z.object({ kind: z.enum(["view", "search", "recipe-open", "filter"]), label: z.string().max(80).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().insert(schema.analyticsEvents).values({ kind: args.kind, label: args.label.slice(0, 80) });
      return { ok: true };
    },
  }),

  adminStats: defineAction({
    description: "Admin only: aggregate usage counts for the last 30 days (no personal data).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ events: z.array(z.object({ kind: z.string(), label: z.string(), count: z.number() })), accounts: z.number(), publicRecipes: z.number(), openReports: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30);
      const events = await db.select({ kind: schema.analyticsEvents.kind, label: schema.analyticsEvents.label, count: sql<number>`count(*)` })
        .from(schema.analyticsEvents).where(gt(schema.analyticsEvents.createdAt, since))
        .groupBy(schema.analyticsEvents.kind, schema.analyticsEvents.label).orderBy(desc(sql`count(*)`)).limit(50);
      const [accounts] = await db.select({ n: sql<number>`count(*)` }).from(schema.accounts);
      const [pub] = await db.select({ n: sql<number>`count(*)` }).from(schema.userRecipes).where(eq(schema.userRecipes.visibility, "public"));
      const [open] = await db.select({ n: sql<number>`count(*)` }).from(schema.reports).where(eq(schema.reports.status, "open"));
      return { events, accounts: accounts?.n ?? 0, publicRecipes: pub?.n ?? 0, openReports: open?.n ?? 0 };
    },
  }),
  submitFeedback: defineAction({
    description: "Saves a bug report, feedback message or tester survey for admin review (rate limited, optional screenshot).",
    request: z.object({
      token: z.string().max(200).optional(),
      kind: z.enum(["bug", "feedback", "survey", "contact", "enquiry"]),
      category: z.string().trim().max(60).default(""),
      screen: z.string().trim().max(60).default(""),
      message: z.string().trim().max(3000).default(""),
      steps: z.string().trim().max(2000).default(""),
      expected: z.string().trim().max(1000).default(""),
      actual: z.string().trim().max(1000).default(""),
      severity: z.enum(["low", "medium", "high", "blocker"]).default("medium"),
      screenshot: z.string().max(450000).default(""),
      device: z.string().trim().max(300).default(""),
      contactName: z.string().trim().max(80).default(""),
      contactEmail: z.string().trim().toLowerCase().max(160).default(""),
      itemName: z.string().trim().max(120).default(""),
    }),
    response: z.object({ ok: z.boolean(), id: z.number(), askedBy: z.number() }),
    async handler(ctx, args) {
      const account = await accountForToken(ctx, args.token);
      if (args.kind === "enquiry") {
        if (!args.contactName && !account) throw new Error("Please add your name so we can reply.");
        const email = args.contactEmail || account?.email || "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Please enter a valid email address.");
        if (args.category.startsWith("Missing") && !args.itemName) throw new Error("Please name the missing item.");
      }
      const who = account ? `account:${account.id}` : `guest:${args.contactEmail || "anon"}`;
      if (await rateLimited(ctx, who, "feedback", 10, 60 * 60 * 1000)) {
        throw new Error("Thanks — you've sent several reports in the last hour. Please wait a while before sending more.");
      }
      await recordAttempt(ctx, who, "feedback");
      if (args.screenshot && !/^data:image\/(jpeg|png|webp);base64,/.test(args.screenshot)) {
        throw new Error("Screenshot must be a JPEG, PNG or WebP image.");
      }
      const [row] = await ctx.db<typeof schema>().insert(schema.feedback).values({
        accountId: account?.id ?? null, kind: args.kind, category: args.category, screen: args.screen,
        message: args.message, steps: args.steps, expected: args.expected, actual: args.actual,
        severity: args.severity, screenshot: args.screenshot, device: args.device,
        contactName: args.contactName || account?.name || "",
        contactEmail: args.contactEmail || account?.email || "",
        itemName: args.itemName,
      }).returning();
      // Duplicate detection: how many people asked for the same missing item.
      let askedBy = 1;
      if (args.itemName) {
        const all = await ctx.db<typeof schema>().select({ itemName: schema.feedback.itemName, category: schema.feedback.category }).from(schema.feedback);
        askedBy = all.filter((f) => f.category === args.category && f.itemName.trim().toLowerCase() === args.itemName.trim().toLowerCase()).length;
      }
      ctx.invalidateQueries();
      return { ok: true, id: row?.id ?? 0, askedBy };
    },
  }),

  adminListFeedback: defineAction({
    description: "Admin only: lists bug reports, feedback and tester surveys for triage.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ items: z.array(z.object({ id: z.number(), kind: z.string(), category: z.string(), screen: z.string(), message: z.string(), steps: z.string(), expected: z.string(), actual: z.string(), severity: z.string(), device: z.string(), status: z.string(), hasScreenshot: z.boolean(), createdAt: z.string(), contactName: z.string(), contactEmail: z.string(), itemName: z.string(), linkedRef: z.string(), askedBy: z.number() })) }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const rows = await ctx.db<typeof schema>().select().from(schema.feedback).orderBy(desc(schema.feedback.id)).limit(200);
      const counts = new Map<string, number>();
      for (const r of rows) {
        if (!r.itemName) continue;
        const key = `${r.category}|${r.itemName.trim().toLowerCase()}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return { items: rows.map((r) => ({ id: r.id, kind: r.kind, category: r.category, screen: r.screen, message: r.message, steps: r.steps, expected: r.expected, actual: r.actual, severity: r.severity, device: r.device, status: r.status, hasScreenshot: Boolean(r.screenshot), createdAt: r.createdAt.toISOString(), contactName: r.contactName, contactEmail: r.contactEmail, itemName: r.itemName, linkedRef: r.linkedRef, askedBy: r.itemName ? (counts.get(`${r.category}|${r.itemName.trim().toLowerCase()}`) ?? 1) : 0 })) };
    },
  }),

  adminUpdateFeedback: defineAction({
    description: "Admin only: sets a feedback/bug report status (new, reviewing, fixed, wontfix).",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive(), status: z.enum(["new", "reviewing", "fixed", "wontfix", "added", "declined"]), linkedRef: z.string().trim().max(200).optional() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      await ctx.db<typeof schema>().update(schema.feedback).set({ status: args.status, ...(args.linkedRef !== undefined ? { linkedRef: args.linkedRef } : {}) }).where(eq(schema.feedback.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminListTesters: defineAction({
    description: "Admin only: lists accounts flagged as beta testers, and can toggle the tester flag by email.",
    request: z.object({ token: z.string().max(200), email: z.string().trim().toLowerCase().max(160).optional(), makeTester: z.boolean().optional() }),
    response: z.object({ testers: z.array(z.object({ id: z.number(), name: z.string(), email: z.string() })) }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      if (args.email) {
        await db.update(schema.accounts).set({ isTester: args.makeTester ? 1 : 0 }).where(eq(schema.accounts.email, args.email));
      }
      const rows = await db.select().from(schema.accounts).where(eq(schema.accounts.isTester, 1));
      ctx.invalidateQueries();
      return { testers: rows.map((r) => ({ id: r.id, name: r.name, email: r.email })) };
    },
  }),

  setInventoryQuantity: defineAction({
    description: "Sets the pantry quantity note (for example '2 bags') for an ingredient in the signed-in person's inventory.",
    request: z.object({ token: z.string().max(200), ingredientId: z.string().min(1).max(80), quantity: z.string().trim().max(40) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.inventory)
        .where(and(eq(schema.inventory.accountId, account.id), eq(schema.inventory.ingredientId, args.ingredientId))).limit(1);
      if (!row) throw new Error("That ingredient isn't in your inventory yet — tick it first.");
      await db.update(schema.inventory).set({ quantity: args.quantity }).where(eq(schema.inventory.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listComments: defineAction({
    description: "Lists visible comments/questions on a library or public recipe.",
    request: z.object({ recipeRef: z.string().min(1).max(80) }),
    response: z.object({ comments: z.array(z.object({ id: z.number(), name: z.string(), body: z.string(), createdAt: z.string() })) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.recipeRef.startsWith("user:")) {
        const id = Number(args.recipeRef.slice(5));
        const [row] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, id)).limit(1);
        if (!row || row.visibility !== "public") return { comments: [] };
      }
      const rows = await db.select().from(schema.comments)
        .where(and(eq(schema.comments.recipeRef, args.recipeRef), eq(schema.comments.status, "visible")))
        .orderBy(desc(schema.comments.id)).limit(100);
      const names = new Map((await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)).map((a) => [a.id, a.name]));
      return { comments: rows.map((r) => ({ id: r.id, name: names.get(r.accountId) ?? "A cook", body: r.body, createdAt: r.createdAt.toISOString() })) };
    },
  }),

  addComment: defineAction({
    description: "Adds a comment or question to a library or public recipe (rate limited, moderated).",
    request: z.object({ token: z.string().max(200), recipeRef: z.string().min(1).max(80), body: z.string().trim().min(1).max(1000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (args.recipeRef.startsWith("user:")) {
        const id = Number(args.recipeRef.slice(5));
        const [row] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, id)).limit(1);
        if (!row || (row.visibility !== "public" && row.accountId !== account.id)) throw new Error("That recipe isn't available for comments.");
      }
      if (await rateLimited(ctx, `account:${account.id}`, "comment", 20, 60 * 60 * 1000)) {
        throw new Error("You've posted several comments in the last hour — please wait a while.");
      }
      await recordAttempt(ctx, `account:${account.id}`, "comment");
      await db.insert(schema.comments).values({ accountId: account.id, recipeRef: args.recipeRef, body: args.body });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminModerateComment: defineAction({
    description: "Admin only: hides a comment.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      await ctx.db<typeof schema>().update(schema.comments).set({ status: "hidden" }).where(eq(schema.comments.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFollow: defineAction({
    description: "Follows or unfollows a recipe creator.",
    request: z.object({ token: z.string().max(200), creatorId: z.number().int().positive() }),
    response: z.object({ following: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (args.creatorId === account.id) throw new Error("You can't follow yourself.");
      const db = ctx.db<typeof schema>();
      const [creator] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, args.creatorId)).limit(1);
      if (!creator) throw new Error("That creator doesn't exist.");
      const [existing] = await db.select().from(schema.follows)
        .where(and(eq(schema.follows.followerId, account.id), eq(schema.follows.creatorId, args.creatorId))).limit(1);
      if (existing) {
        await db.delete(schema.follows).where(eq(schema.follows.id, existing.id));
        ctx.invalidateQueries();
        return { following: false };
      }
      await db.insert(schema.follows).values({ followerId: account.id, creatorId: args.creatorId });
      ctx.invalidateQueries();
      return { following: true };
    },
  }),

  listRecipeVersions: defineAction({
    description: "Lists previous versions of the signed-in person's own recipe (edit history).",
    request: z.object({ token: z.string().max(200), recipeId: z.number().int().positive() }),
    response: z.object({ versions: z.array(z.object({ id: z.number(), title: z.string(), createdAt: z.string() })) }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [recipe] = await db.select().from(schema.userRecipes).where(eq(schema.userRecipes.id, args.recipeId)).limit(1);
      if (!recipe || recipe.accountId !== account.id) throw new Error("You can only see version history for your own recipes.");
      const rows = await db.select().from(schema.recipeVersions)
        .where(eq(schema.recipeVersions.recipeId, args.recipeId)).orderBy(desc(schema.recipeVersions.id)).limit(50);
      return { versions: rows.map((r) => ({ id: r.id, title: r.title, createdAt: r.createdAt.toISOString() })) };
    },
  }),

  createHousehold: defineAction({
    description: "Creates a household for shared pantry and shopping list, with an invite code.",
    request: z.object({ token: z.string().max(200), name: z.string().trim().min(1).max(60) }),
    response: z.object({ id: z.number(), inviteCode: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (existing) throw new Error("You're already in a household. Leave it before creating another.");
      const inviteCode = randomHex(4).toUpperCase();
      const [hh] = await db.insert(schema.households).values({ name: args.name, ownerId: account.id, inviteCode }).returning();
      if (!hh) throw new Error("Could not create the household.");
      await db.insert(schema.householdMembers).values({ householdId: hh.id, accountId: account.id, role: "owner" });
      ctx.invalidateQueries();
      return { id: hh.id, inviteCode };
    },
  }),

  joinHousehold: defineAction({
    description: "Joins a household with its invite code (shared pantry and shopping list, members only).",
    request: z.object({ token: z.string().max(200), inviteCode: z.string().trim().min(4).max(20) }),
    response: z.object({ ok: z.boolean(), name: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      if (await rateLimited(ctx, `account:${account.id}`, "household-join", 10, 60 * 60 * 1000)) {
        throw new Error("Too many join attempts — please wait a while and check the invite code.");
      }
      await recordAttempt(ctx, `account:${account.id}`, "household-join");
      const [existing] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (existing) throw new Error("You're already in a household.");
      const [hh] = await db.select().from(schema.households).where(eq(schema.households.inviteCode, args.inviteCode.toUpperCase())).limit(1);
      if (!hh) throw new Error("That invite code doesn't match a household.");
      const members = await db.select({ n: sql<number>`count(*)` }).from(schema.householdMembers).where(eq(schema.householdMembers.householdId, hh.id));
      if ((members[0]?.n ?? 0) >= 12) throw new Error("That household is full (12 members).");
      await db.insert(schema.householdMembers).values({ householdId: hh.id, accountId: account.id, role: "member" });
      ctx.invalidateQueries();
      return { ok: true, name: hh.name };
    },
  }),

  leaveHousehold: defineAction({
    description: "Leaves the current household (the owner leaving deletes the household and its shared list).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [membership] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (!membership) return { ok: true };
      if (membership.role === "owner") {
        await db.delete(schema.householdShopping).where(eq(schema.householdShopping.householdId, membership.householdId));
        await db.delete(schema.householdMembers).where(eq(schema.householdMembers.householdId, membership.householdId));
        await db.delete(schema.households).where(eq(schema.households.id, membership.householdId));
      } else {
        await db.delete(schema.householdMembers).where(eq(schema.householdMembers.id, membership.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  householdShoppingAdd: defineAction({
    description: "Adds an item to the household's shared shopping list (members only).",
    request: z.object({ token: z.string().max(200), ingredientId: z.string().min(1).max(80), label: z.string().trim().min(1).max(80), note: z.string().trim().max(120).default("") }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [membership] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (!membership) throw new Error("Join or create a household first.");
      await db.insert(schema.householdShopping).values({ householdId: membership.householdId, ingredientId: args.ingredientId, label: args.label, note: args.note, addedBy: account.id });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  householdShoppingUpdate: defineAction({
    description: "Ticks off or removes a household shopping item (members only).",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive(), done: z.boolean().optional(), remove: z.boolean().default(false) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [membership] = await db.select().from(schema.householdMembers).where(eq(schema.householdMembers.accountId, account.id)).limit(1);
      if (!membership) throw new Error("Join or create a household first.");
      const [item] = await db.select().from(schema.householdShopping).where(eq(schema.householdShopping.id, args.id)).limit(1);
      if (!item || item.householdId !== membership.householdId) throw new Error("That item isn't on your household list.");
      if (args.remove) await db.delete(schema.householdShopping).where(eq(schema.householdShopping.id, args.id));
      else await db.update(schema.householdShopping).set({ done: args.done ? 1 : 0 }).where(eq(schema.householdShopping.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveCustomIngredient: defineAction({
    description: "Creates or edits the signed-in person's own ingredient (private by default, optionally submitted for public catalogue review).",
    request: z.object({
      token: z.string().max(200),
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1).max(80),
      category: z.enum(["Pantry", "Dairy", "Produce", "Spices", "Flours", "Herbs", "Bread", "Meat & Seafood"]),
      subcategory: z.string().trim().max(60).default(""),
      region: z.string().trim().max(60).default("Global"),
      unitType: z.string().trim().max(30).default(""),
      aliases: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
      flags: z.record(z.string().max(30), z.enum(["contains", "free", "not-sure"])).default({}),
      tier1: z.string().trim().max(60).default(""),
      tier2: z.string().trim().max(60).default(""),
      pantryStapleTier: z.number().int().min(0).max(2).default(2),
      defaultUnitType: z.enum(["weight", "volume", "count"]).default("weight"),
      substitutionGroupId: z.string().trim().max(60).default(""),
      submitForReview: z.boolean().default(false),
    }),
    response: z.object({ id: z.number(), ingredientId: z.string(), status: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const slugBase = args.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "ingredient";
      // dietary_flags[] derived from the creator's contains/free/not-sure
      // flags: a restriction is only claimed when every relevant flag is
      // explicitly "free" (not-sure never certifies).
      const free = (k: string) => args.flags[k] === "free";
      const dietaryFlags: string[] = [];
      if (free("meat") && free("fish") && free("shellfish")) dietaryFlags.push("vegetarian");
      if (dietaryFlags.includes("vegetarian") && free("egg") && free("dairy")) dietaryFlags.push("vegan");
      if (free("egg")) dietaryFlags.push("eggless", "egg_free");
      if (free("dairy")) dietaryFlags.push("dairy-free", "dairy_free");
      if (free("gluten")) dietaryFlags.push("gluten-free", "gluten_free");
      if (free("wheat")) dietaryFlags.push("wheat-free", "wheat_free");
      if (free("peanut") && free("tree-nut")) dietaryFlags.push("nut-free", "nut_free");
      if (free("peanut")) dietaryFlags.push("peanut-free", "peanut_free");
      if (free("tree-nut")) dietaryFlags.push("tree-nut-free", "tree_nut_free");
      if (free("soy")) dietaryFlags.push("soy-free", "soy_free");
      if (free("sesame")) dietaryFlags.push("sesame-free", "sesame_free");
      if (free("mustard")) dietaryFlags.push("mustard-free", "mustard_free");
      if (free("onion") && free("garlic")) dietaryFlags.push("no-onion-garlic", "no_onion_garlic");
      const values = {
        accountId: account.id, name: args.name, category: args.category, subcategory: args.subcategory,
        region: args.region, unitType: args.unitType, aliases: JSON.stringify(args.aliases),
        flags: JSON.stringify(args.flags),
        canonicalName: args.name, synonyms: JSON.stringify(args.aliases),
        tier1: args.tier1, tier2: args.tier2,
        pantryStapleTier: args.pantryStapleTier,
        dietaryFlags: JSON.stringify(dietaryFlags),
        substitutionGroupId: args.substitutionGroupId,
        defaultUnitType: args.defaultUnitType,
        status: args.submitForReview ? "pending" : "private",
      };
      if (args.id) {
        const [existing] = await db.select().from(schema.customIngredients).where(eq(schema.customIngredients.id, args.id)).limit(1);
        if (!existing || existing.accountId !== account.id) throw new Error("You can only edit your own ingredients.");
        await db.update(schema.customIngredients)
          .set({ ...values, status: existing.status === "approved" ? "approved" : values.status })
          .where(eq(schema.customIngredients.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id, ingredientId: existing.slug, status: existing.status === "approved" ? "approved" : values.status };
      }
      const mine = await db.select({ n: sql<number>`count(*)` }).from(schema.customIngredients).where(eq(schema.customIngredients.accountId, account.id));
      if ((mine[0]?.n ?? 0) >= 200) throw new Error("You've reached the limit of 200 custom ingredients.");
      const slug = `custom:${account.id}:${slugBase}`;
      const [dupe] = await db.select().from(schema.customIngredients)
        .where(and(eq(schema.customIngredients.accountId, account.id), eq(schema.customIngredients.slug, slug))).limit(1);
      if (dupe && dupe.status !== "deleted") throw new Error("You already have an ingredient with that name.");
      const [row] = await db.insert(schema.customIngredients).values({ ...values, slug }).returning();
      if (!row) throw new Error("Could not save your ingredient.");
      ctx.invalidateQueries();
      return { id: row.id, ingredientId: slug, status: values.status };
    },
  }),

  deleteCustomIngredient: defineAction({
    description: "Deletes the signed-in person's custom ingredient (recipes using it keep their label and are not broken).",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.customIngredients).where(eq(schema.customIngredients.id, args.id)).limit(1);
      if (!existing || existing.accountId !== account.id) throw new Error("You can only delete your own ingredients.");
      await db.update(schema.customIngredients).set({ status: "deleted" }).where(eq(schema.customIngredients.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminReviewCustomIngredient: defineAction({
    description: "Admin only: approves a submitted ingredient into the public catalogue, merges it into an existing catalogue ingredient, or declines it.",
    request: z.object({
      token: z.string().max(200), id: z.number().int().positive(),
      decision: z.enum(["approve", "merge", "decline"]),
      mergedInto: z.string().trim().max(80).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.customIngredients).where(eq(schema.customIngredients.id, args.id)).limit(1);
      if (!existing) throw new Error("That ingredient doesn't exist.");
      const status = args.decision === "approve" ? "approved" : args.decision === "merge" ? "merged" : "private";
      await db.update(schema.customIngredients)
        .set({ status, mergedInto: args.decision === "merge" ? args.mergedInto : "" })
        .where(eq(schema.customIngredients.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminListCustomIngredients: defineAction({
    description: "Admin only: lists custom ingredients submitted for public catalogue review.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ items: z.array(z.object({ id: z.number(), name: z.string(), category: z.string(), status: z.string(), ownerName: z.string(), aliases: z.array(z.string()) })) }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.customIngredients).where(eq(schema.customIngredients.status, "pending"));
      const names = new Map((await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)).map((a) => [a.id, a.name]));
      return { items: rows.map((r) => ({ id: r.id, name: r.name, category: r.category, status: r.status, ownerName: names.get(r.accountId) ?? "A cook", aliases: (() => { try { return JSON.parse(r.aliases) as string[]; } catch { return []; } })() })) };
    },
  }),


  /* ---- Recommendation privacy & feedback learning ---- */
  setPersonalization: defineAction({
    description: "Turns personalised recommendations on or off for the signed-in account.",
    request: z.object({ token: z.string().max(200), enabled: z.boolean() }),
    response: z.object({ ok: z.boolean(), personalization: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      await ctx.db<typeof schema>().update(schema.accounts)
        .set({ personalization: args.enabled ? 1 : 0 }).where(eq(schema.accounts.id, account.id));
      ctx.invalidateQueries();
      return { ok: true, personalization: args.enabled };
    },
  }),

  recFeedback: defineAction({
    description: "Records recommendation feedback (not interested / more like this) so future recommendations learn per account.",
    request: z.object({
      token: z.string().max(200),
      recipeRef: z.string().trim().min(1).max(80),
      signal: z.enum(["not-interested", "more-like-this"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.recFeedback).where(and(
        eq(schema.recFeedback.accountId, account.id), eq(schema.recFeedback.recipeRef, args.recipeRef)));
      await db.insert(schema.recFeedback).values({ accountId: account.id, recipeRef: args.recipeRef, signal: args.signal });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearRecHistory: defineAction({
    description: "Clears all recommendation feedback history for the signed-in account.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      await ctx.db<typeof schema>().delete(schema.recFeedback).where(eq(schema.recFeedback.accountId, account.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  /* ---- Developer API keys (future revenue product) ----
     Keys are shown once at creation; only a SHA-256 hash + prefix are stored.
     Plans/quotas, scopes, expiry, rotate/revoke, usage metering and an audit
     log are ready now; payments stay parked until pre-launch. */
  createApiKey: defineAction({
    description: "Generates a developer API key for the signed-in account. The full key is returned once and never stored — only its hash and prefix are kept.",
    request: z.object({
      token: z.string().max(200),
      name: z.string().trim().min(1).max(60),
      environment: z.enum(["test", "live"]).default("test"),
      scopes: z.array(z.enum(API_SCOPES)).min(1).max(4).default(["recipes:read"]),
      plan: z.enum(["free", "starter", "growth", "enterprise"]).default("free"),
      expiresInDays: z.number().int().min(0).max(3650).default(0),
      ipAllowlist: z.string().trim().max(500).default(""),
      domainAllowlist: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number(), apiKey: z.string(), prefix: z.string(), plan: z.string(), monthlyLimit: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.accountId, account.id));
      const ent = await entitlements(ctx, account);
      if (existing.filter((k) => k.revoked === 0).length >= ent.maxApiKeys) {
        throw new Error(`You already have ${ent.maxApiKeys} active API keys on your plan. Revoke one before creating another.`);
      }
      // Paid API tiers align with account tiers: Free -> free quota,
      // Premium -> starter quota, admin -> any (quota testing). Higher
      // tiers unlock when payments go live; until then they downgrade.
      const tierRank: Record<ApiPlan, number> = { free: 0, starter: 1, growth: 2, enterprise: 3 };
      const plan: ApiPlan = tierRank[args.plan] <= tierRank[ent.maxApiPlan] ? args.plan : ent.maxApiPlan;
      const secret = randomHex(24);
      const apiKey = `mmf_${args.environment}_${secret}`;
      const prefix = apiKey.slice(0, 12);
      const [row] = await db.insert(schema.apiKeys).values({
        accountId: account.id, name: args.name, prefix, keyHash: await sha256(apiKey),
        environment: args.environment, scopes: args.scopes.join(","), plan,
        monthlyLimit: API_PLANS[plan].monthlyLimit,
        ipAllowlist: args.ipAllowlist, domainAllowlist: args.domainAllowlist,
        expiresAt: args.expiresInDays ? new Date(Date.now() + args.expiresInDays * 86400000) : null,
      }).returning({ id: schema.apiKeys.id });
      await db.insert(schema.apiAudit).values({ accountId: account.id, action: "key.created", detail: `${args.name} (${prefix}…, ${args.environment}, ${plan})` });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0, apiKey, prefix, plan, monthlyLimit: API_PLANS[plan].monthlyLimit };
    },
  }),

  listApiKeys: defineAction({
    description: "Lists the signed-in account's API keys (prefix, scopes, plan, usage this month, expiry, last used) — never the key itself.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({
      keys: z.array(z.object({
        id: z.number(), name: z.string(), prefix: z.string(), environment: z.string(),
        scopes: z.array(z.string()), plan: z.string(), monthlyLimit: z.number(),
        usedThisMonth: z.number(), revoked: z.boolean(),
        expiresAt: z.string().nullable(), lastUsedAt: z.string().nullable(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.accountId, account.id)).orderBy(desc(schema.apiKeys.id));
      const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
      const usage = await db.select().from(schema.apiUsage).where(gt(schema.apiUsage.createdAt, monthStart));
      const used = new Map<number, number>();
      for (const u of usage) used.set(u.apiKeyId, (used.get(u.apiKeyId) ?? 0) + 1);
      return {
        keys: rows.map((k) => ({
          id: k.id, name: k.name, prefix: k.prefix, environment: k.environment,
          scopes: k.scopes.split(",").filter(Boolean), plan: k.plan, monthlyLimit: k.monthlyLimit,
          usedThisMonth: used.get(k.id) ?? 0, revoked: k.revoked === 1,
          expiresAt: k.expiresAt?.toISOString() ?? null,
          lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
          createdAt: k.createdAt.toISOString(),
        })),
      };
    },
  }),

  revokeApiKey: defineAction({
    description: "Revokes one of the signed-in account's API keys immediately.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [key] = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.id, args.id)).limit(1);
      if (!key || key.accountId !== account.id) throw new Error("That API key doesn't exist.");
      await db.update(schema.apiKeys).set({ revoked: 1 }).where(eq(schema.apiKeys.id, args.id));
      await db.insert(schema.apiAudit).values({ accountId: account.id, action: "key.revoked", detail: `${key.name} (${key.prefix}…)` });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  rotateApiKey: defineAction({
    description: "Rotates an API key: revokes the old secret and returns a new one (shown once) with the same name, scopes and plan.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ id: z.number(), apiKey: z.string(), prefix: z.string() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [key] = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.id, args.id)).limit(1);
      if (!key || key.accountId !== account.id || key.revoked === 1) throw new Error("That API key can't be rotated.");
      const apiKey = `mmf_${key.environment}_${randomHex(24)}`;
      const prefix = apiKey.slice(0, 12);
      await db.update(schema.apiKeys).set({ keyHash: await sha256(apiKey), prefix }).where(eq(schema.apiKeys.id, args.id));
      await db.insert(schema.apiAudit).values({ accountId: account.id, action: "key.rotated", detail: `${key.name} (${prefix}…)` });
      ctx.invalidateQueries();
      return { id: args.id, apiKey, prefix };
    },
  }),

  apiV1: defineAction({
    description: "Versioned developer API (/api/v1): recipes search by ingredients and match %, recipe detail, serving suggestions, ingredients encyclopedia, dietary filters, Chef's Encyclopedia techniques and recommendations. Authenticated by API key, scope-checked, quota-metered; only library/public content is served.",
    request: z.object({
      apiKey: z.string().trim().min(10).max(200),
      path: z.string().trim().min(1).max(200),
      params: z.object({
        q: z.string().max(120).optional(),
        ingredients: z.string().max(2000).optional(),
        dietary: z.string().max(500).optional(),
        course: z.string().max(40).optional(),
        cuisine: z.string().max(60).optional(),
        category: z.string().max(40).optional(),
        page: z.number().int().min(1).max(10000).optional(),
        perPage: z.number().int().min(1).max(100).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        recipes: z.string().max(4000).optional(),
      }).default({}),
    }),
    response: z.object({ status: z.number(), body: z.unknown() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const hash = await sha256(args.apiKey);
      const [key] = await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.keyHash, hash)).limit(1);
      const record = async (status: number) => {
        if (key) await db.insert(schema.apiUsage).values({ apiKeyId: key.id, endpoint: args.path.slice(0, 120), status });
      };
      if (!key || key.revoked === 1 || !safeEqual(key.keyHash, hash)) {
        return { status: 401, body: { error: { code: "invalid_key", message: "API key is missing, invalid or revoked. Send it as a Bearer token over HTTPS." } } };
      }
      if (key.expiresAt && key.expiresAt.getTime() < Date.now()) {
        await record(401);
        return { status: 401, body: { error: { code: "key_expired", message: "This API key has expired. Rotate or create a new key." } } };
      }
      // Monthly quota + per-minute rate limit.
      const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
      const monthUsage = await db.select({ n: sql<number>`count(*)` }).from(schema.apiUsage)
        .where(and(eq(schema.apiUsage.apiKeyId, key.id), gt(schema.apiUsage.createdAt, monthStart)));
      if ((monthUsage[0]?.n ?? 0) >= key.monthlyLimit) {
        await record(429);
        return { status: 429, body: { error: { code: "quota_exceeded", message: `Monthly limit of ${key.monthlyLimit} calls reached for the ${key.plan} plan. Upgrade or wait for the next month.` } } };
      }
      const minuteUsage = await db.select({ n: sql<number>`count(*)` }).from(schema.apiUsage)
        .where(and(eq(schema.apiUsage.apiKeyId, key.id), gt(schema.apiUsage.createdAt, new Date(Date.now() - 60000))));
      if ((minuteUsage[0]?.n ?? 0) >= 120) {
        await record(429);
        return { status: 429, body: { error: { code: "rate_limited", message: "Rate limit: 120 calls per minute per key. Slow down and retry." } } };
      }
      const result = dispatchApiV1(args.path, args.params, key.scopes.split(",").filter(Boolean));
      await record(result.status);
      await db.update(schema.apiKeys).set({ lastUsedAt: new Date() }).where(eq(schema.apiKeys.id, key.id));
      return result;
    },
  }),

  adminApiUsage: defineAction({
    description: "Admin only: API keys, usage and audit overview for spotting abuse and planning quotas.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({
      totalKeys: z.number(), activeKeys: z.number(), callsThisMonth: z.number(),
      topEndpoints: z.array(z.object({ endpoint: z.string(), calls: z.number() })),
      recentAudit: z.array(z.object({ action: z.string(), detail: z.string(), createdAt: z.string() })),
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      if (account.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const keys = await db.select().from(schema.apiKeys);
      const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
      const usage = await db.select().from(schema.apiUsage).where(gt(schema.apiUsage.createdAt, monthStart));
      const byEndpoint = new Map<string, number>();
      for (const u of usage) byEndpoint.set(u.endpoint, (byEndpoint.get(u.endpoint) ?? 0) + 1);
      const audit = await db.select().from(schema.apiAudit).orderBy(desc(schema.apiAudit.id)).limit(20);
      return {
        totalKeys: keys.length,
        activeKeys: keys.filter((k) => k.revoked === 0).length,
        callsThisMonth: usage.length,
        topEndpoints: [...byEndpoint].map(([endpoint, calls]) => ({ endpoint, calls })).sort((a, b) => b.calls - a.calls).slice(0, 10),
        recentAudit: audit.map((a) => ({ action: a.action, detail: a.detail, createdAt: a.createdAt.toISOString() })),
      };
    },
  }),

  /* ---- Paid-ready billing: status + admin grants. Checkout/portal/webhook
     live in the Cloudflare worker (Stripe secret stays in env vars there);
     with no keys configured payments are disabled and nobody is charged. */
  getBilling: defineAction({
    description: "Returns the signed-in account's plan, subscription status (trial/active/grace/canceled/admin grant), entitlements, and whether Stripe payments are configured on this deployment.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({
      plan: z.string(), subscriptionStatus: z.string(), premiumUntil: z.string().nullable(),
      cancelAtPeriodEnd: z.boolean(), paymentsEnabled: z.boolean(), mode: z.string(),
      priceMonthlyDisplay: z.string(), priceYearlyDisplay: z.string(), trialDays: z.number(),
      entitlements: z.object({
        maxCollections: z.number(), maxApiKeys: z.number(), maxApiPlan: z.string(),
        advancedExports: z.boolean(), prioritySupport: z.boolean(),
      }),
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const sub = await subscriptionFor(ctx, account.id);
      const pub = publicAccount(account, sub);
      const cfg = billingConfig(billingEnv(ctx));
      const ent = entitlementsFor(account, sub);
      return {
        plan: pub.plan, subscriptionStatus: pub.subscriptionStatus,
        premiumUntil: pub.premiumUntil, cancelAtPeriodEnd: pub.cancelAtPeriodEnd,
        paymentsEnabled: cfg.paymentsEnabled, mode: cfg.mode,
        priceMonthlyDisplay: cfg.priceMonthlyDisplay,
        priceYearlyDisplay: cfg.priceYearlyDisplay, trialDays: cfg.trialDays,
        entitlements: {
          maxCollections: ent.maxCollections, maxApiKeys: ent.maxApiKeys,
          maxApiPlan: ent.maxApiPlan, advancedExports: ent.advancedExports,
          prioritySupport: ent.prioritySupport,
        },
      };
    },
  }),

  adminGrantPremium: defineAction({
    description: "Admin only: grants Premium to an account by email for a number of months (tester grants, no payment), or revokes an admin grant back to Free.",
    request: z.object({
      token: z.string().max(200),
      email: z.string().trim().toLowerCase().email().max(160),
      months: z.number().int().min(0).max(120).default(12),
    }),
    response: z.object({ ok: z.boolean(), email: z.string(), plan: z.string(), premiumUntil: z.string().nullable() }),
    async handler(ctx, args) {
      const admin = await requireAccount(ctx, args.token);
      if (admin.isAdmin !== 1) throw new Error("Admin access only.");
      const db = ctx.db<typeof schema>();
      const [target] = await db.select().from(schema.accounts).where(eq(schema.accounts.email, args.email)).limit(1);
      if (!target) throw new Error("No account with that email yet — ask them to sign up first.");
      const existing = await subscriptionFor(ctx, target.id);
      if (args.months === 0) {
        if (existing && existing.grantedByAdmin !== 1 && existing.provider === "stripe") {
          throw new Error("That account has a Stripe subscription — cancel it in Stripe / the billing portal instead.");
        }
        if (existing) {
          await db.update(schema.subscriptions)
            .set({ plan: "free", status: "none", grantedByAdmin: 0, currentPeriodEnd: null, updatedAt: new Date() })
            .where(eq(schema.subscriptions.id, existing.id));
        }
        await db.update(schema.accounts).set({ plan: "free" }).where(eq(schema.accounts.id, target.id));
        ctx.invalidateQueries();
        return { ok: true, email: target.email, plan: "free", premiumUntil: null };
      }
      const until = new Date(Date.now() + args.months * 30 * 86400000);
      const values = {
        accountId: target.id, plan: "premium" as const, status: "admin_grant",
        provider: "admin", currentPeriodEnd: until, trialEnd: null, graceUntil: null,
        cancelAtPeriodEnd: 0, grantedByAdmin: 1, updatedAt: new Date(),
      };
      if (existing) await db.update(schema.subscriptions).set(values).where(eq(schema.subscriptions.id, existing.id));
      else await db.insert(schema.subscriptions).values(values);
      await db.update(schema.accounts).set({ plan: "premium" }).where(eq(schema.accounts.id, target.id));
      ctx.invalidateQueries();
      return { ok: true, email: target.email, plan: "premium", premiumUntil: until.toISOString() };
    },
  }),
  /* ---- Combined shopping lists + weekly schedule helpers + meal prep ---- */
  saveShoppingList: defineAction({
    description: "Saves a named combined shopping list (built from multiple recipes, quantities aggregated and grouped by department) to the signed-in account.",
    request: z.object({
      token: z.string().max(200),
      name: z.string().trim().min(1).max(80),
      recipes: z.array(z.object({ ref: z.string().max(120), title: z.string().max(160), servings: z.number().int().min(1).max(100) })).max(60).default([]),
      items: z.array(z.object({
        ingredientId: z.string().max(80), label: z.string().max(80),
        quantity: z.string().max(80).default(""), department: z.string().max(60).default(""),
        done: z.boolean().default(false),
      })).min(1).max(300),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const existing = await db.select({ n: sql<number>`count(*)` }).from(schema.shoppingLists)
        .where(eq(schema.shoppingLists.accountId, account.id));
      if ((existing[0]?.n ?? 0) >= 50) throw new Error("Saved shopping list limit reached (50). Delete an old list first.");
      const [row] = await db.insert(schema.shoppingLists)
        .values({ accountId: account.id, name: args.name, recipes: JSON.stringify(args.recipes) }).returning();
      if (!row) throw new Error("Could not save that shopping list.");
      await db.insert(schema.shoppingListItems).values(args.items.map((i) => ({
        listId: row.id, ingredientId: i.ingredientId, label: i.label,
        quantity: i.quantity, department: i.department, done: i.done ? 1 : 0,
      })));
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateShoppingListItem: defineAction({
    description: "Ticks off, edits the quantity of, or removes one item on a saved named shopping list.",
    request: z.object({
      token: z.string().max(200), listId: z.number().int().positive(), itemId: z.number().int().positive(),
      done: z.boolean().optional(), quantity: z.string().max(80).optional(), remove: z.boolean().optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [list] = await db.select().from(schema.shoppingLists).where(eq(schema.shoppingLists.id, args.listId)).limit(1);
      if (!list || list.accountId !== account.id) throw new Error("That shopping list isn't yours.");
      const [item] = await db.select().from(schema.shoppingListItems).where(eq(schema.shoppingListItems.id, args.itemId)).limit(1);
      if (!item || item.listId !== args.listId) throw new Error("That item isn't on this list.");
      if (args.remove) {
        await db.delete(schema.shoppingListItems).where(eq(schema.shoppingListItems.id, args.itemId));
      } else {
        await db.update(schema.shoppingListItems).set({
          ...(args.done !== undefined ? { done: args.done ? 1 : 0 } : {}),
          ...(args.quantity !== undefined ? { quantity: args.quantity } : {}),
        }).where(eq(schema.shoppingListItems.id, args.itemId));
      }
      await db.update(schema.shoppingLists).set({ updatedAt: new Date() }).where(eq(schema.shoppingLists.id, args.listId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteShoppingList: defineAction({
    description: "Deletes one saved named shopping list belonging to the signed-in person.",
    request: z.object({ token: z.string().max(200), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [list] = await db.select().from(schema.shoppingLists).where(eq(schema.shoppingLists.id, args.id)).limit(1);
      if (!list || list.accountId !== account.id) throw new Error("That shopping list isn't yours.");
      await db.delete(schema.shoppingListItems).where(eq(schema.shoppingListItems.listId, args.id));
      await db.delete(schema.shoppingLists).where(eq(schema.shoppingLists.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  copyMealWeek: defineAction({
    description: "Copies a whole week of the meal schedule (Mon-Sun, all slots, with servings) to another week, replacing that week's entries.",
    request: z.object({
      token: z.string().max(200),
      fromWeekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      toWeekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ ok: z.boolean(), copied: z.number() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const dayMs = 86400000;
      const from = new Date(`${args.fromWeekStart}T00:00:00Z`).getTime();
      const to = new Date(`${args.toWeekStart}T00:00:00Z`).getTime();
      const key = (t: number) => new Date(t).toISOString().slice(0, 10);
      const mine = await db.select().from(schema.mealPlan).where(eq(schema.mealPlan.accountId, account.id));
      const source = mine.filter((m) => m.date >= key(from) && m.date <= key(from + 6 * dayMs));
      for (const m of mine.filter((x) => x.date >= key(to) && x.date <= key(to + 6 * dayMs))) {
        await db.delete(schema.mealPlan).where(eq(schema.mealPlan.id, m.id));
      }
      for (const m of source) {
        const offset = Math.round((new Date(`${m.date}T00:00:00Z`).getTime() - from) / dayMs);
        await db.insert(schema.mealPlan).values({
          accountId: account.id, date: key(to + offset * dayMs),
          slot: m.slot, recipeRef: m.recipeRef, servings: m.servings,
        });
      }
      ctx.invalidateQueries();
      return { ok: true, copied: source.length };
    },
  }),

  swapMealPlan: defineAction({
    description: "Swaps two entries in the weekly meal schedule (dates/slots and servings move with each recipe).",
    request: z.object({
      token: z.string().max(200),
      aId: z.number().int().positive(), bId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [a] = await db.select().from(schema.mealPlan).where(eq(schema.mealPlan.id, args.aId)).limit(1);
      const [b] = await db.select().from(schema.mealPlan).where(eq(schema.mealPlan.id, args.bId)).limit(1);
      if (!a || !b || a.accountId !== account.id || b.accountId !== account.id) {
        throw new Error("Both meals must be on your own schedule to swap them.");
      }
      await db.update(schema.mealPlan)
        .set({ date: b.date, slot: b.slot }).where(eq(schema.mealPlan.id, a.id));
      await db.update(schema.mealPlan)
        .set({ date: a.date, slot: a.slot }).where(eq(schema.mealPlan.id, b.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  togglePrepCheck: defineAction({
    description: "Ticks or unticks one meal-prep checklist task for a week, saved to the account.",
    request: z.object({
      token: z.string().max(200),
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      taskKey: z.string().trim().min(1).max(160),
      done: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.prepChecks)
        .where(and(
          eq(schema.prepChecks.accountId, account.id),
          eq(schema.prepChecks.weekStart, args.weekStart),
          eq(schema.prepChecks.taskKey, args.taskKey),
        )).limit(1);
      if (existing) {
        await db.update(schema.prepChecks).set({ done: args.done ? 1 : 0 })
          .where(eq(schema.prepChecks.id, existing.id));
      } else {
        await db.insert(schema.prepChecks).values({
          accountId: account.id, weekStart: args.weekStart,
          taskKey: args.taskKey, done: args.done ? 1 : 0,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
