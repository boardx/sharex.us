CREATE TABLE workspaces (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL
);
CREATE TABLE connections (
 id TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL, label TEXT NOT NULL, cipher TEXT NOT NULL, UNIQUE(workspace,channel)
);
CREATE TABLE posts (
 id TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 channel TEXT NOT NULL, content TEXT NOT NULL, due INTEGER NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('draft','scheduled','sending','manual','done','sent','failed','unknown','cancelled')),
 connection TEXT, attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL,
 updated INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '', remote_id TEXT, created INTEGER NOT NULL
);
CREATE INDEX due_posts ON posts(status,next_try);
CREATE INDEX inflight ON posts(status,updated);
CREATE INDEX workspace_posts ON posts(workspace,updated DESC);
CREATE TABLE routines (
 workspace TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE, brief TEXT NOT NULL,
 interval_days INTEGER NOT NULL, next_run INTEGER NOT NULL, last_result TEXT NOT NULL DEFAULT '', run_id TEXT NOT NULL
);
CREATE INDEX due_routines ON routines(next_run);
CREATE TABLE leads (email TEXT PRIMARY KEY, plan TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE counters (day INTEGER NOT NULL, scope TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (day,scope));
CREATE TABLE health (key TEXT PRIMARY KEY, ts INTEGER NOT NULL);
