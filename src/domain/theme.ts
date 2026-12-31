// Pure rules for the look of the app: which theme is active, and accents that stay readable.
import type { Mode } from './types'

export type Theme = 'light' | 'dark'

/** "auto" follows the phone; "light" and "dark" ignore it. */
export function resolveTheme(mode: Mode, systemPrefersDark: boolean): Theme {
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light'
  return mode
}

/** The page colour of the wide layout in each theme (kept equal to --bg in styles/tokens.css). The phone has a background: backgrounds.ts. */
export const THEME_COLOR: Record<Theme, string> = { light: '#f2f0ed', dark: '#05060a' }

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as [number, number, number]
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two "#rrggbb" colours: 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const MIN_TEXT_CONTRAST = 4.5
const ACCENT_STEP = 0.05

/**
 * A main colour, nudged just far enough (towards black on light, towards white on dark) to be readable as small
 * text on `surface`. Colours that are already readable are returned as is.
 */
export function readableAccent(color: string, theme: Theme, surface: string): string {
  const towards = theme === 'light' ? 0 : 255
  const [r, g, b] = channels(color)
  for (let amount = 0; amount <= 1.0001; amount += ACCENT_STEP) {
    const mix = (value: number): string => Math.round(value + (towards - value) * amount).toString(16).padStart(2, '0')
    const candidate = amount === 0 ? color : `#${mix(r)}${mix(g)}${mix(b)}`
    if (contrastRatio(candidate, surface) >= MIN_TEXT_CONTRAST) return candidate
  }
  return theme === 'light' ? '#000000' : '#ffffff'
}
