-- One-time migration for the LIVE database. Run it BEFORE deploying the version that uses it (the old version ignores the table):
--   npx wrangler d1 execute unidash --remote --file worker/migrations/2026-12-30-calendars.sql
-- A fresh database does not need it: worker/schema.sql already contains this.
-- The college calendar links checked in the background for new assignments. `cipher` holds the link and the fingerprints of the
-- assignments already seen, encrypted with the CALENDAR_KEY secret (which is not in the database).
CREATE TABLE IF NOT EXISTS calendars (
  device_id TEXT PRIMARY KEY,
  cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  checked_at INTEGER NOT NULL
);
