import { describe, expect, it } from 'vitest'
import { BACKGROUNDS } from './backgrounds'
import { THEME_COLOR, contrastRatio, readableAccent, resolveTheme } from './theme'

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

describe('THEME_COLOR', () => {
  it('has a browser bar colour for each theme', () => {
    expect(THEME_COLOR).toEqual({ light: '#f2f0ed', dark: '#05060a' })
  })
})

describe('readableAccent', () => {
  const colours = [...Object.values(BACKGROUNDS).map(({ colors }) => colors[0]), '#ffe600', '#101060', '#000000', '#ffffff']

  it.each(['light', 'dark'] as const)('is readable (4.5:1) on the flat %s page and on every plain background', (theme) => {
    const surfaces = [THEME_COLOR, BACKGROUNDS.coral.surface, BACKGROUNDS.mist.surface].map((surface) => surface[theme])
    if (theme === 'dark') surfaces.push(BACKGROUNDS.night.surface.dark) // night is never shown with the light theme
    for (const surface of surfaces) {
      for (const colour of colours) {
        expect(contrastRatio(readableAccent(colour, theme, surface), surface)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('keeps a colour that is already readable', () => {
    expect(readableAccent('#16181f', 'light', THEME_COLOR.light)).toBe('#16181f')
  })

  it('computes known contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})
