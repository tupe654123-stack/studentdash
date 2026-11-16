import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, sanitizePreferences } from './preferences'

describe('DEFAULT_PREFERENCES', () => {
  it('is automatic mode, the ocean palette and full motion', () => {
    expect(DEFAULT_PREFERENCES).toEqual({ mode: 'auto', palette: 'ocean', motion: 'full' })
  })
})

describe('sanitizePreferences', () => {
  it.each([[{}], [null], ['text'], [42], [[]], [undefined]])('returns the defaults for %j', (input) => {
    expect(sanitizePreferences(input)).toEqual(DEFAULT_PREFERENCES)
  })

  it('keeps valid values', () => {
    const input = { mode: 'dark', palette: 'sunset', motion: 'calm' }
    expect(sanitizePreferences(input)).toEqual(input)
  })

  it('replaces each invalid value with its own default and keeps the valid ones', () => {
    expect(sanitizePreferences({ mode: 'neon', palette: 'mint', motion: 'turbo' })).toEqual({
      mode: 'auto',
      palette: 'mint',
      motion: 'full',
    })
  })

  it('keeps a custom colour together with the custom palette', () => {
    expect(sanitizePreferences({ palette: 'custom', customColor: '#12ab34' })).toEqual({
      mode: 'auto',
      palette: 'custom',
      motion: 'full',
      customColor: '#12ab34',
    })
  })

  it('falls back to the ocean palette when the custom colour is missing or invalid', () => {
    expect(sanitizePreferences({ palette: 'custom' }).palette).toBe('ocean')
    const bad = sanitizePreferences({ palette: 'custom', customColor: 'red' })
    expect(bad.palette).toBe('ocean')
    expect(bad).not.toHaveProperty('customColor')
  })

  it('drops a custom colour when the palette is a preset', () => {
    expect(sanitizePreferences({ palette: 'ocean', customColor: '#123456' })).not.toHaveProperty('customColor')
  })

  it('does not keep unknown keys', () => {
    expect(sanitizePreferences({ mode: 'dark', evil: 1 })).not.toHaveProperty('evil')
  })
})
