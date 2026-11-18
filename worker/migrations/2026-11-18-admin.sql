-- One-time migration for the LIVE database (it already has the older tables). Run once:
--   npx wrangler d1 execute unidash --remote --file worker/migrations/2026-11-18-admin.sql
-- A fresh database does not need it: worker/schema.sql already contains all of this.
ALTER TABLE devices ADD COLUMN announcements INTEGER NOT NULL DEFAULT 0;
ALTER TABLE devices ADD COLUMN last_announcement_id INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message TEXT NOT NULL,
  sender TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
