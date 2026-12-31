-- One current decision per workspace and capability. No AI output, draft text or credential is retained.
CREATE TABLE team_work (
 workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 id INTEGER NOT NULL CHECK(id BETWEEN 101 AND 200),
 phase TEXT NOT NULL CHECK(phase IN ('open','working','done')),
 revision INTEGER NOT NULL,
 started INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 baseline TEXT NOT NULL,
 target TEXT,
 level INTEGER NOT NULL CHECK(level BETWEEN 0 AND 3),
 PRIMARY KEY (workspace,id)
);
