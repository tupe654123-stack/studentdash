import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, sanitizePreferences } from './preferences'

describe('DEFAULT_PREFERENCES', () => {
  it('is automatic mode, the sky and full motion', () => {
    expect(DEFAULT_PREFERENCES).toEqual({ mode: 'auto', background: 'sky', motion: 'full' })
  })
})

describe('sanitizePreferences', () => {
  it.each([[{}], [null], ['text'], [42], [[]], [undefined]])('returns the defaults for %j', (input) => {
    expect(sanitizePreferences(input)).toEqual(DEFAULT_PREFERENCES)
  })

  it('keeps valid values', () => {
    const input = { mode: 'dark', background: 'coral', motion: 'calm' }
    expect(sanitizePreferences(input)).toEqual(input)
  })

  it('replaces each invalid value with its own default and keeps the valid ones', () => {
    expect(sanitizePreferences({ mode: 'neon', background: 'water', motion: 'turbo' })).toEqual({
      mode: 'auto',
      background: 'water',
      motion: 'full',
    })
  })

  it('reads data saved with the old colour choice: the colour is dropped, everything else is kept', () => {
    expect(sanitizePreferences({ mode: 'dark', palette: 'custom', customColor: '#12ab34', motion: 'calm' })).toEqual({
      mode: 'dark',
      background: 'sky',
      motion: 'calm',
    })
  })

  it('does not keep unknown keys', () => {
    expect(sanitizePreferences({ mode: 'dark', evil: 1 })).not.toHaveProperty('evil')
  })
})
