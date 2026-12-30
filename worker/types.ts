// The shapes the reminders worker works with. The Cloudflare D1 types are written out here (only the few methods we use)
// so the project needs no extra type package.

export interface D1Result {
  meta: { changes: number }
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  run(): Promise<D1Result>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  first<T = Record<string, unknown>>(): Promise<T | null>
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement
  /** Runs the statements in one transaction: all of them or none. */
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>
}

/** The `ASSETS` binding: serves the built app (the files in dist). */
export interface AssetFetcher {
  fetch(request: Request): Promise<Response>
}

/** What Cloudflare hands the worker (see wrangler.jsonc; the private key is a secret). */
export interface Env {
  DB: D1Database
  ASSETS: AssetFetcher
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  VAPID_SUBJECT: string
  /** Optional secret mixed into the hash of a visitor address (see api.ts clientKeyFor). */
  RATE_LIMIT_SALT?: string
  /** SHA-256 (hex) of the admin key. Without it the admin API does not exist. */
  ADMIN_KEY_HASH?: string
  /** 32 random bytes (base64url) that encrypt calendar links. Without it links are never stored and there is no background check. */
  CALENDAR_KEY?: string
}

/** One phone that asked for reminders. The secret is stored only as a hash. */
export interface DeviceRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  timeZone: string
  /** 0-23, local hour of the daily notification. */
  hour: number
  secretHash: string
  /** The local date ("YYYY-MM-DD") of the last notification, or null if none was sent yet. */
  lastSentDate: string | null
  /** The phone asked for announcements from the developer. */
  announcements: boolean
  /** The id of the newest announcement this phone already received. */
  lastAnnouncementId: number
  /** Start (epoch ms) of the current hour used to rate-limit syncs, and how many syncs happened in it. */
  syncWindowStart: number
  syncCount: number
  updatedAt: number
}

/** A message the developer sent to everyone who opted in. */
export interface AnnouncementRow {
  id: number
  title: string
  body: string
  createdAt: number
}

/** A short message from a friend. `sender` is whatever name they typed (may be empty). */
export interface FeedbackRow {
  id: number
  message: string
  sender: string
  createdAt: number
}

/** One upcoming assignment of a device. The title exists only as ciphertext. */
export interface ReminderRow {
  id: string
  /** Due time, epoch milliseconds. */
  dueUtc: number
  cipher: string
  iv: string
}

/** A phone's college calendar, checked in the background. The link and what was already seen exist only as ciphertext. */
export interface CalendarRow {
  deviceId: string
  cipher: string
  iv: string
  /** Epoch ms of the last check; 0 = not checked yet. */
  checkedAt: number
}
