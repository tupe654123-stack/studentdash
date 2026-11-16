// Pure rules for the look of the app: which theme is active and which colours the orb and accents use.
import type { Mode, PaletteId, Preferences } from './types'

export type Theme = 'light' | 'dark'
export type Palette = [string, string, string]

/** "auto" follows the phone; "light" and "dark" ignore it. */
export function resolveTheme(mode: Mode, systemPrefersDark: boolean): Theme {
  if (mode === 'auto') return systemPrefersDark ? 'dark' : 'light'
  return mode
}

/** Three colours per palette: main, second, third. They tint the orb, the border light and the washes. */
export const PALETTES: Record<Exclude<PaletteId, 'custom'>, Palette> = {
  ocean: ['#5b8cff', '#7a5cff', '#22d3ee'],
  sunset: ['#ff6b8b', '#a855f7', '#ff8a5c'],
  mint: ['#34d399', '#22d3ee', '#6366f1'],
  violet: ['#a78bfa', '#f472b6', '#60a5fa'],
  graphite: ['#d6dae3', '#8b93a5', '#5a6275'],
}

/** The colour of the phone's top bar for each theme (kept equal to the app background). */
export const THEME_COLOR: Record<Theme, string> = { light: '#f2f0ed', dark: '#05060a' }

function hexToHue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  if (delta === 0) return 0
  const sector = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  return (sector * 60 + 360) % 360
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const h = ((hue % 360) + 360) % 360
  const s = saturation / 100
  const l = lightness / 100
  const channel = (n: number): string => {
    const k = (n + h / 30) % 12
    const a = s * Math.min(l, 1 - l)
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * value)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** The three colours for the saved preferences. A custom colour gets two companions by rotating its hue. */
export function paletteColors(preferences: Preferences): Palette {
  if (preferences.palette === 'custom' && preferences.customColor) {
    const hue = hexToHue(preferences.customColor)
    return [preferences.customColor, hslToHex(hue + 42, 78, 62), hslToHex(hue - 38, 80, 58)]
  }
  if (preferences.palette === 'custom') return PALETTES.ocean
  return PALETTES[preferences.palette]
}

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
 * The palette's main colour, nudged just far enough (towards black on light, towards white on dark) to be
 * readable as small text on the page background. Pure colours that are already readable are returned as is.
 */
export function readableAccent(color: string, theme: Theme): string {
  const background = THEME_COLOR[theme]
  const towards = theme === 'light' ? 0 : 255
  const [r, g, b] = channels(color)
  for (let amount = 0; amount <= 1.0001; amount += ACCENT_STEP) {
    const mix = (value: number): string => Math.round(value + (towards - value) * amount).toString(16).padStart(2, '0')
    const candidate = amount === 0 ? color : `#${mix(r)}${mix(g)}${mix(b)}`
    if (contrastRatio(candidate, background) >= MIN_TEXT_CONTRAST) return candidate
  }
  return theme === 'light' ? '#000000' : '#ffffff'
}
