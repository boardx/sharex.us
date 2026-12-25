-- Existing manually provisioned workspaces keep their previous access.
CREATE TABLE members (
 workspace TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
 profile TEXT NOT NULL, trial_end INTEGER NOT NULL, source_post TEXT, joined INTEGER NOT NULL,
 customer TEXT UNIQUE, subscription TEXT UNIQUE, plan TEXT, status TEXT NOT NULL DEFAULT 'none',
 paid_until INTEGER NOT NULL DEFAULT 0, cancel_end INTEGER NOT NULL DEFAULT 0,
 revision INTEGER NOT NULL DEFAULT 0,
 checkout_key TEXT UNIQUE, checkout_plan TEXT, checkout_until INTEGER NOT NULL DEFAULT 0,
 checkout_id TEXT UNIQUE, checkout_url TEXT
);
CREATE INDEX member_dates ON members(trial_end,paid_until);
CREATE TABLE billing_events (
 event_id TEXT PRIMARY KEY, workspace TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX event_age ON billing_events(created);
CREATE TABLE support_requests (
 id TEXT PRIMARY KEY, workspace TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
 category TEXT NOT NULL,email TEXT NOT NULL,message TEXT NOT NULL,created INTEGER NOT NULL,resolved INTEGER
);
CREATE INDEX support_open ON support_requests(resolved,created);
