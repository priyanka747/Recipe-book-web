ALTER TABLE meal_plan ADD COLUMN servings INTEGER NOT NULL DEFAULT 4;
--> statement-breakpoint
CREATE TABLE shopping_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  recipes TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE shopping_list_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER NOT NULL,
  ingredient_id TEXT NOT NULL,
  label TEXT NOT NULL,
  quantity TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE prep_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  week_start TEXT NOT NULL,
  task_key TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 1,
  UNIQUE(account_id, week_start, task_key)
);
