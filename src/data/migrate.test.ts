import { describe, expect, it } from 'vitest'
import seed from '../../data/seed.example.json'
import { DEFAULT_PREFERENCES } from '../domain/preferences'
import { CURRENT_SCHEMA_VERSION, migrate } from './migrate'

describe('migrate', () => {
  it('exposes the current schema version as 2', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(2)
  })

  it('treats data without schemaVersion (the seed file shape) as version 1 and upgrades it to 2', () => {
    expect(migrate(seed)).toMatchObject({
      schemaVersion: 2,
      courses: seed.courses,
      preferences: DEFAULT_PREFERENCES,
    })
  })

  it('upgrades a version-1 blob to version 2 with default preferences, leaving the rest untouched', () => {
    const v1 = { ...seed, schemaVersion: 1, isSample: false }
    expect(migrate(v1)).toEqual({ ...v1, schemaVersion: 2, preferences: DEFAULT_PREFERENCES })
  })

  it('leaves a current version-2 blob unchanged', () => {
    const blob = { ...seed, schemaVersion: 2, isSample: false, preferences: { mode: 'dark', background: 'silk', motion: 'off' } }
    expect(migrate(blob)).toEqual(blob)
  })

  it('returns an unknown newer version untouched so validation can reject it', () => {
    const future = { ...seed, schemaVersion: 999 }
    expect(migrate(future)).toEqual(future)
  })

  it('returns non-object input untouched', () => {
    expect(migrate(null)).toBeNull()
    expect(migrate('text')).toBe('text')
    expect(migrate(42)).toBe(42)
  })
})
