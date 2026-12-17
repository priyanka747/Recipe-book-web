ALTER TABLE custom_ingredients ADD COLUMN canonical_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN synonyms TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN tier1 TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN tier2 TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN pantry_staple_tier INTEGER NOT NULL DEFAULT 2;
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN dietary_flags TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN substitution_group_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE custom_ingredients ADD COLUMN default_unit_type TEXT NOT NULL DEFAULT 'weight';
