CREATE TABLE IF NOT EXISTS mail_tickets (
 id TEXT PRIMARY KEY, mailbox TEXT NOT NULL CHECK(mailbox IN ('hello','support')),
 sender TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
 created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', touched INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_ticket_status ON mail_tickets(status,created);
CREATE TABLE IF NOT EXISTS mail_preferences (
 address TEXT PRIMARY KEY, choice TEXT NOT NULL CHECK(choice IN ('pending','unsubscribed')),updated INTEGER NOT NULL
);
