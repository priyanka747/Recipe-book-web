CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'none',
  provider TEXT NOT NULL DEFAULT 'none',
  provider_customer_id TEXT NOT NULL DEFAULT '',
  provider_subscription_id TEXT NOT NULL DEFAULT '',
  price_id TEXT NOT NULL DEFAULT '',
  current_period_end INTEGER,
  trial_end INTEGER,
  grace_until INTEGER,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  granted_by_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE billing_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'stripe',
  provider_event_id TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  account_id INTEGER,
  status TEXT NOT NULL DEFAULT 'processed',
  created_at INTEGER NOT NULL
);
