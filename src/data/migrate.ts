// Upgrades stored/imported data from older shapes to the current one.
//
// How to change the data shape in the future (say, add a field):
//   1. Bump CURRENT_SCHEMA_VERSION and the `schemaVersion` literal in domain/types.ts.
//   2. Add a step below that turns a version N blob into a version N+1 blob.
//   3. Add a test for that step.
import { isRecord } from './guards'

export const CURRENT_SCHEMA_VERSION = 1

/**
 * Brings `raw` up to the current schema version. It never throws and never
 * judges the data: unknown or newer versions come back untouched so that
 * validation can reject them with a clear message.
 */
export function migrate(raw: unknown): unknown {
  if (!isRecord(raw)) return raw
  // The seed file the user writes by hand has no schemaVersion: it is version 1 content.
  if (!('schemaVersion' in raw)) return { ...raw, schemaVersion: 1 }
  return raw
}
