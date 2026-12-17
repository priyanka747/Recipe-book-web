ALTER TABLE accounts ADD COLUMN password_iterations INTEGER NOT NULL DEFAULT 100000;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN recovery_hash TEXT;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN expires_at TEXT;
--> statement-breakpoint
CREATE TABLE auth_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, kind TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE account_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, kind TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE ratings (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, recipe_ref TEXT NOT NULL, stars INTEGER NOT NULL, review TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, recipe_id INTEGER NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE collections (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE collection_items (id INTEGER PRIMARY KEY AUTOINCREMENT, collection_id INTEGER NOT NULL, recipe_ref TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE meal_plan (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, date TEXT NOT NULL, slot TEXT NOT NULL, recipe_ref TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE analytics_events (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
