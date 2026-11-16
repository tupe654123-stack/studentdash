// Upgrades stored/imported data from older shapes to the current one.
//
// How to change the data shape in the future (say, add a field):
//   1. Bump CURRENT_SCHEMA_VERSION and the `schemaVersion` literal in domain/types.ts.
//   2. Add a step below that turns a version N blob into a version N+1 blob.
//   3. Add a test for that step.
import { DEFAULT_PREFERENCES } from '../domain/preferences'
import { isRecord } from './guards'

export const CURRENT_SCHEMA_VERSION = 2

/**
 * Brings `raw` up to the current schema version. It never throws and never
 * judges the data: unknown or newer versions come back untouched so that
 * validation can reject them with a clear message.
 *
 * Steps:
 *   v1 -> v2: adds `preferences` (look and motion settings) with their defaults.
 */
export function migrate(raw: unknown): unknown {
  if (!isRecord(raw)) return raw
  // The seed file the user writes by hand has no schemaVersion: it is version 1 content.
  let current: Record<string, unknown> = 'schemaVersion' in raw ? raw : { ...raw, schemaVersion: 1 }
  if (current.schemaVersion === 1) {
    current = { ...current, schemaVersion: 2, preferences: DEFAULT_PREFERENCES }
  }
  return current
}
