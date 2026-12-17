ALTER TABLE feedback ADD COLUMN contact_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE feedback ADD COLUMN contact_email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE feedback ADD COLUMN item_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE feedback ADD COLUMN linked_ref TEXT NOT NULL DEFAULT '';
