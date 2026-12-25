ALTER TABLE posts ADD COLUMN campaign TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN destination TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN clicks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN leads INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN sales INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN revenue_cents INTEGER NOT NULL DEFAULT 0;

CREATE TABLE agent_keys(
 id TEXT PRIMARY KEY,
 workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 name TEXT NOT NULL, scope TEXT NOT NULL CHECK(scope IN ('draft','event','report')),
 secret_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL
);
CREATE INDEX keys_by_workspace ON agent_keys(workspace,created);
CREATE TABLE events(
 workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 event_id TEXT NOT NULL, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 type TEXT NOT NULL CHECK(type IN ('lead','sale')), value_cents INTEGER NOT NULL,
 created INTEGER NOT NULL, PRIMARY KEY(workspace,event_id)
);
CREATE INDEX events_by_post ON events(post_id);
CREATE INDEX events_by_date ON events(created);
CREATE TRIGGER capture_event AFTER INSERT ON events BEGIN
 UPDATE posts SET
 leads=leads+(NEW.type='lead'), sales=sales+(NEW.type='sale'),
 revenue_cents=revenue_cents+NEW.value_cents
 WHERE id=NEW.post_id AND workspace=NEW.workspace;
END;
