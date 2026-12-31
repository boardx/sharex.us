-- No guest text, fingerprints, location or contact details in this counter.
CREATE TABLE site_daily (
 day INTEGER NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('launch','ai','template')),
 hits INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(day,event)
);
-- One verified first invoice per workspace, preserved across subscription changes.
ALTER TABLE members ADD COLUMN first_paid_invoice TEXT;
ALTER TABLE members ADD COLUMN first_paid_cents INTEGER;
ALTER TABLE members ADD COLUMN first_paid_at INTEGER;
ALTER TABLE members ADD COLUMN first_paid_live INTEGER;
ALTER TABLE members ADD COLUMN first_paid_plan TEXT;
