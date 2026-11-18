// Helpers for the worker's tests only (never bundled into the worker).
// `sqliteD1()` runs the REAL schema.sql on Node's built-in SQLite and answers like Cloudflare D1, so the repository's SQL
// is tested for real instead of against a hand-written fake.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { D1Database, D1PreparedStatement, D1Result, DeviceRow } from './types'

type SqlValue = string | number | null

class SqliteStatement implements D1PreparedStatement {
  private readonly database: DatabaseSync
  private readonly sql: string
  private readonly values: SqlValue[]

  constructor(database: DatabaseSync, sql: string, values: SqlValue[] = []) {
    this.database = database
    this.sql = sql
    this.values = values
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqliteStatement(this.database, this.sql, values as SqlValue[])
  }

  async run(): Promise<D1Result> {
    return this.runNow()
  }

  runNow(): D1Result {
    const result = this.database.prepare(this.sql).run(...this.values)
    return { meta: { changes: Number(result.changes) } }
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    return { results: this.database.prepare(this.sql).all(...this.values) as T[] }
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    return (this.database.prepare(this.sql).get(...this.values) as T | undefined) ?? null
  }
}

/** A fresh in-memory database with the real schema, shaped like a D1 binding. */
export function sqliteD1(): D1Database {
  const database = new DatabaseSync(':memory:')
  database.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  return {
    prepare: (query) => new SqliteStatement(database, query),
    async batch(statements) {
      database.exec('BEGIN')
      try {
        const results = statements.map((statement) => (statement as SqliteStatement).runNow())
        database.exec('COMMIT')
        return results
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    },
  }
}

/** A valid device row; tests override only what they care about. */
export function deviceRow(overrides: Partial<DeviceRow> = {}): DeviceRow {
  return {
    id: 'a'.repeat(32),
    endpoint: 'https://web.push.apple.com/send/abc',
    p256dh: 'p'.repeat(87),
    auth: 'a'.repeat(22),
    timeZone: 'Asia/Jerusalem',
    hour: 18,
    secretHash: 'hash',
    lastSentDate: null,
    announcements: false,
    lastAnnouncementId: 0,
    syncWindowStart: 0,
    syncCount: 0,
    updatedAt: 0,
    ...overrides,
  }
}
