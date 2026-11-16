import { describe, expect, it } from 'vitest'
import seed from '../../data/seed.example.json'
import { CURRENT_SCHEMA_VERSION, migrate } from './migrate'

describe('migrate', () => {
  it('exposes the current schema version as 1', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1)
  })

  it('treats data without schemaVersion (the seed file shape) as version 1', () => {
    expect(migrate(seed)).toMatchObject({ schemaVersion: 1, courses: seed.courses })
  })

  it('leaves a current version-1 blob unchanged', () => {
    const blob = { ...seed, schemaVersion: 1, isSample: false }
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
