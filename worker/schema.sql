-- The reminders database (Cloudflare D1, which is SQLite). Apply with:
--   npx wrangler d1 execute unidash --remote --file worker/schema.sql
-- The server never holds an assignment title in clear text: only the encrypted `cipher` and its `iv`.

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  hour INTEGER NOT NULL,
  secret_hash TEXT NOT NULL,
  last_sent_date TEXT,
  announcements INTEGER NOT NULL DEFAULT 0,
  last_announcement_id INTEGER NOT NULL DEFAULT 0,
  sync_window_start INTEGER NOT NULL,
  sync_count INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Counts requests per client (a hash of the visitor address, never the address) so one source cannot flood the API.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

-- Announcements the developer sends (admin screen). Each phone that opted in gets each one once.
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Short messages friends send from the app. No device id is stored with them.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message TEXT NOT NULL,
  sender TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Small facts (for example when the minute job last ran).
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
  device_id TEXT NOT NULL,
  id TEXT NOT NULL,
  due_utc INTEGER NOT NULL,
  cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  PRIMARY KEY (device_id, id)
);

-- The college calendar links checked in the background for new assignments. `cipher` holds the link and the fingerprints of the
-- assignments already seen, encrypted with a key made from the VAPID_PRIVATE_KEY secret (which is not
-- in the database). The worker creates this table by itself when it is missing (repository.ts, ensureCalendarTable).
CREATE TABLE IF NOT EXISTS calendars (
  device_id TEXT PRIMARY KEY,
  cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  checked_at INTEGER NOT NULL
);
