CREATE TABLE custom_ingredients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT 'Global',
  unit_type TEXT NOT NULL DEFAULT '',
  aliases TEXT NOT NULL DEFAULT '[]',
  flags TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'private',
  merged_into TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
