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

CREATE TABLE IF NOT EXISTS reminders (
  device_id TEXT NOT NULL,
  id TEXT NOT NULL,
  due_utc INTEGER NOT NULL,
  cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  PRIMARY KEY (device_id, id)
);
