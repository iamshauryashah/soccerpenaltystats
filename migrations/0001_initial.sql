CREATE TABLE IF NOT EXISTS penalty_snapshots (
  season INTEGER PRIMARY KEY,
  refreshed_at TEXT NOT NULL,
  records TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monthly_imports (
  month TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_day TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0
);
