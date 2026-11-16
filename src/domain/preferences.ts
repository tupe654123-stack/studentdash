// How the app looks and moves. Saved with the rest of the data, so a backup restores it too.
// `sanitizePreferences` is the only way raw (stored, imported, or typed) values become Preferences:
// every field falls back to its default on its own, so one bad value never loses the others.
import type { Mode, Motion, PaletteId, Preferences } from './types'

const MODES: readonly Mode[] = ['light', 'dark', 'auto']
const PALETTES: readonly PaletteId[] = ['ocean', 'sunset', 'mint', 'violet', 'graphite', 'custom']
const MOTIONS: readonly Motion[] = ['full', 'calm', 'off']
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/

export const DEFAULT_PREFERENCES: Preferences = { mode: 'auto', palette: 'ocean', motion: 'full' }

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback
}

export function sanitizePreferences(input: unknown): Preferences {
  const source: Record<string, unknown> =
    typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}

  const mode = pick(source.mode, MODES, DEFAULT_PREFERENCES.mode)
  const motion = pick(source.motion, MOTIONS, DEFAULT_PREFERENCES.motion)
  const palette = pick(source.palette, PALETTES, DEFAULT_PREFERENCES.palette)

  // A custom colour only makes sense together with the "custom" palette, and must be #RRGGBB.
  if (palette === 'custom') {
    const color = source.customColor
    if (typeof color === 'string' && HEX_COLOR.test(color)) return { mode, palette, motion, customColor: color }
    return { mode, palette: DEFAULT_PREFERENCES.palette, motion }
  }
  return { mode, palette, motion }
}
