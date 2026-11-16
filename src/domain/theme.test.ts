import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES } from './preferences'
import { PALETTES, THEME_COLOR, contrastRatio, paletteColors, readableAccent, resolveTheme } from './theme'

describe('resolveTheme', () => {
  it.each([
    ['light', true, 'light'],
    ['light', false, 'light'],
    ['dark', true, 'dark'],
    ['dark', false, 'dark'],
    ['auto', true, 'dark'],
    ['auto', false, 'light'],
  ] as const)('mode %s with system dark=%s gives %s', (mode, systemDark, expected) => {
    expect(resolveTheme(mode, systemDark)).toBe(expected)
  })
})

describe('paletteColors', () => {
  it('returns the ocean palette by default', () => {
    expect(paletteColors(DEFAULT_PREFERENCES)).toEqual(['#5b8cff', '#7a5cff', '#22d3ee'])
  })

  it('returns each preset palette', () => {
    expect(paletteColors({ ...DEFAULT_PREFERENCES, palette: 'sunset' })).toEqual(['#ff6b8b', '#a855f7', '#ff8a5c'])
    expect(paletteColors({ ...DEFAULT_PREFERENCES, palette: 'mint' })).toEqual(PALETTES.mint)
    expect(paletteColors({ ...DEFAULT_PREFERENCES, palette: 'violet' })).toEqual(PALETTES.violet)
    expect(paletteColors({ ...DEFAULT_PREFERENCES, palette: 'graphite' })).toEqual(PALETTES.graphite)
  })

  it('builds a three-colour palette from a custom colour, starting with that colour', () => {
    const [a, b, c] = paletteColors({ ...DEFAULT_PREFERENCES, palette: 'custom', customColor: '#5b8cff' })
    expect(a).toBe('#5b8cff')
    expect(b).toMatch(/^#[0-9a-f]{6}$/)
    expect(c).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set([a, b, c]).size).toBe(3)
  })

  it('gives different companion colours for different custom colours', () => {
    const red = paletteColors({ ...DEFAULT_PREFERENCES, palette: 'custom', customColor: '#ff0000' })
    const green = paletteColors({ ...DEFAULT_PREFERENCES, palette: 'custom', customColor: '#00ff00' })
    expect(red[1]).not.toBe(green[1])
  })

  it('falls back to ocean when the custom palette has no colour', () => {
    expect(paletteColors({ ...DEFAULT_PREFERENCES, palette: 'custom' })).toEqual(PALETTES.ocean)
  })
})

describe('THEME_COLOR', () => {
  it('has a browser bar colour for each theme', () => {
    expect(THEME_COLOR).toEqual({ light: '#f2f0ed', dark: '#05060a' })
  })
})

describe('readableAccent', () => {
  const colours = [...Object.values(PALETTES).map((palette) => palette[0]), '#ffe600', '#101060', '#000000', '#ffffff']

  it.each(['light', 'dark'] as const)('is readable (4.5:1) on the %s background for every palette and extreme custom colours', (theme) => {
    for (const colour of colours) {
      expect(contrastRatio(readableAccent(colour, theme), THEME_COLOR[theme])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps a colour that is already readable', () => {
    expect(readableAccent('#16181f', 'light')).toBe('#16181f')
  })

  it('computes known contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})
