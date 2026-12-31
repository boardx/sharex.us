CREATE TABLE IF NOT EXISTS sx_runs (
  slot INTEGER PRIMARY KEY,
  started INTEGER NOT NULL,
  status INTEGER NOT NULL DEFAULT 0 CHECK(status IN (0,1,2)),
  summary TEXT CHECK(length(summary)<=8000),
  brief TEXT CHECK(length(brief)<=50000)
);
CREATE TABLE IF NOT EXISTS sx_quota (
  day TEXT PRIMARY KEY,
  at_ms INTEGER NOT NULL,
  reserved INTEGER NOT NULL CHECK(reserved=5),
  choice TEXT CHECK(choice IN ('A','B','C')),
  focus TEXT NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER
);
CREATE TABLE IF NOT EXISTS sx_policy (
  id INTEGER PRIMARY KEY CHECK(id=1),
  running INTEGER NOT NULL CHECK(running IN(0,1)),
  ai_enabled INTEGER NOT NULL CHECK(ai_enabled IN(0,1))
);
INSERT OR IGNORE INTO sx_policy(id,running,ai_enabled) VALUES (1,1,0);
