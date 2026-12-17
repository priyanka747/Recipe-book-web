import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  passwordIterations: integer("password_iterations").notNull().default(100000),
  isAdmin: integer("is_admin").notNull().default(0),
  isTester: integer("is_tester").notNull().default(0),
  plan: text("plan").notNull().default("free"),
  emailVerified: integer("email_verified").notNull().default(0),
  recoveryHash: text("recovery_hash"),
  personalization: integer("personalization").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const userRecipes = sqliteTable("user_recipes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  visibility: text("visibility", { enum: ["public", "private"] }).notNull().default("private"),
  title: text("title").notNull(),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const inventory = sqliteTable("inventory", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  ingredientId: text("ingredient_id").notNull(),
  expiresAt: text("expires_at"),
  quantity: text("quantity").notNull().default(""),
});

export const shoppingItems = sqliteTable("shopping_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  ingredientId: text("ingredient_id").notNull(),
  label: text("label").notNull(),
  note: text("note").notNull().default(""),
  done: integer("done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const savedRecipes = sqliteTable("saved_recipes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  recipeRef: text("recipe_ref").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const authAttempts = sqliteTable("auth_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull(),
  kind: text("kind").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const accountTokens = sqliteTable("account_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  kind: text("kind").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  used: integer("used").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const ratings = sqliteTable("ratings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  recipeRef: text("recipe_ref").notNull(),
  stars: integer("stars").notNull(),
  review: text("review").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const reports = sqliteTable("reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  recipeId: integer("recipe_id").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const collections = sqliteTable("collections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const collectionItems = sqliteTable("collection_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  collectionId: integer("collection_id").notNull(),
  recipeRef: text("recipe_ref").notNull(),
});

export const mealPlan = sqliteTable("meal_plan", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  date: text("date").notNull(),
  slot: text("slot").notNull(),
  recipeRef: text("recipe_ref").notNull(),
  servings: integer("servings").notNull().default(4),
});

export const analyticsEvents = sqliteTable("analytics_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  label: text("label").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const feedback = sqliteTable("feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id"),
  kind: text("kind").notNull(),
  category: text("category").notNull().default(""),
  screen: text("screen").notNull().default(""),
  message: text("message").notNull().default(""),
  steps: text("steps").notNull().default(""),
  expected: text("expected").notNull().default(""),
  actual: text("actual").notNull().default(""),
  severity: text("severity").notNull().default("medium"),
  screenshot: text("screenshot").notNull().default(""),
  device: text("device").notNull().default(""),
  contactName: text("contact_name").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  itemName: text("item_name").notNull().default(""),
  linkedRef: text("linked_ref").notNull().default(""),
  status: text("status").notNull().default("new"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const comments = sqliteTable("comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  recipeRef: text("recipe_ref").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("visible"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const follows = sqliteTable("follows", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  followerId: integer("follower_id").notNull(),
  creatorId: integer("creator_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const recipeVersions = sqliteTable("recipe_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  recipeId: integer("recipe_id").notNull(),
  accountId: integer("account_id").notNull(),
  title: text("title").notNull(),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const households = sqliteTable("households", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  ownerId: integer("owner_id").notNull(),
  inviteCode: text("invite_code").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const householdMembers = sqliteTable("household_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id").notNull(),
  accountId: integer("account_id").notNull(),
  role: text("role").notNull().default("member"),
});

export const householdShopping = sqliteTable("household_shopping", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id").notNull(),
  ingredientId: text("ingredient_id").notNull(),
  label: text("label").notNull(),
  note: text("note").notNull().default(""),
  done: integer("done").notNull().default(0),
  addedBy: integer("added_by").notNull(),
});

export const customIngredients = sqliteTable("custom_ingredients", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  subcategory: text("subcategory").notNull().default(""),
  region: text("region").notNull().default("Global"),
  unitType: text("unit_type").notNull().default(""),
  aliases: text("aliases").notNull().default("[]"),
  flags: text("flags").notNull().default("{}"),
  status: text("status").notNull().default("private"),
  mergedInto: text("merged_into").notNull().default(""),
  // Essential matching schema fields (3-tier hierarchy + staple weighting).
  canonicalName: text("canonical_name").notNull().default(""),
  synonyms: text("synonyms").notNull().default("[]"),
  tier1: text("tier1").notNull().default(""),
  tier2: text("tier2").notNull().default(""),
  pantryStapleTier: integer("pantry_staple_tier").notNull().default(2),
  dietaryFlags: text("dietary_flags").notNull().default("[]"),
  substitutionGroupId: text("substitution_group_id").notNull().default(""),
  defaultUnitType: text("default_unit_type").notNull().default("weight"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* ---- Developer API (future revenue product): keys are stored hashed only. */
export const apiKeys = sqliteTable("api_keys", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  environment: text("environment", { enum: ["test", "live"] }).notNull().default("test"),
  scopes: text("scopes").notNull().default("recipes:read"),
  plan: text("plan", { enum: ["free", "starter", "growth", "enterprise"] }).notNull().default("free"),
  monthlyLimit: integer("monthly_limit").notNull().default(1000),
  ipAllowlist: text("ip_allowlist").notNull().default(""),
  domainAllowlist: text("domain_allowlist").notNull().default(""),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
  revoked: integer("revoked").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const apiUsage = sqliteTable("api_usage", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  apiKeyId: integer("api_key_id").notNull(),
  endpoint: text("endpoint").notNull(),
  status: integer("status").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const apiAudit = sqliteTable("api_audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* ---- Recommendation feedback learning, per account. */
export const recFeedback = sqliteTable("rec_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  recipeRef: text("recipe_ref").notNull(),
  signal: text("signal", { enum: ["not-interested", "more-like-this"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* ---- Paid-ready billing (Stripe test mode first; no charges until launch).
   One subscription row per account; accounts.plan mirrors the effective plan
   for cheap reads, this table is the source of truth for status/dates. */
export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull().unique(),
  plan: text("plan", { enum: ["free", "premium"] }).notNull().default("free"),
  // none | trialing | active | past_due | grace | canceled | incomplete | admin_grant
  status: text("status").notNull().default("none"),
  provider: text("provider").notNull().default("none"),
  providerCustomerId: text("provider_customer_id").notNull().default(""),
  providerSubscriptionId: text("provider_subscription_id").notNull().default(""),
  priceId: text("price_id").notNull().default(""),
  currentPeriodEnd: integer("current_period_end", { mode: "timestamp_ms" }),
  trialEnd: integer("trial_end", { mode: "timestamp_ms" }),
  graceUntil: integer("grace_until", { mode: "timestamp_ms" }),
  cancelAtPeriodEnd: integer("cancel_at_period_end").notNull().default(0),
  grantedByAdmin: integer("granted_by_admin").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* Webhook idempotency ledger: one row per provider event id. */
export const billingEvents = sqliteTable("billing_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider").notNull().default("stripe"),
  providerEventId: text("provider_event_id").notNull().unique(),
  type: text("type").notNull(),
  accountId: integer("account_id"),
  status: text("status").notNull().default("processed"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* Named combined shopping lists built from multiple recipes. */
export const shoppingLists = sqliteTable("shopping_lists", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  name: text("name").notNull(),
  recipes: text("recipes").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const shoppingListItems = sqliteTable("shopping_list_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  listId: integer("list_id").notNull(),
  ingredientId: text("ingredient_id").notNull(),
  label: text("label").notNull(),
  quantity: text("quantity").notNull().default(""),
  department: text("department").notNull().default(""),
  done: integer("done").notNull().default(0),
});

/* Meal-prep checklist tick-offs, per account and week. */
export const prepChecks = sqliteTable("prep_checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  weekStart: text("week_start").notNull(),
  taskKey: text("task_key").notNull(),
  done: integer("done").notNull().default(1),
});
