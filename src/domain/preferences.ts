// How the app looks and moves. Saved with the rest of the data, so a backup restores it too.
// `sanitizePreferences` is the only way raw (stored, imported, or typed) values become Preferences:
// every field falls back to its default on its own, so one bad value never loses the others.
import { BACKGROUND_IDS } from './backgrounds'
import type { Mode, Motion, Preferences } from './types'

const MODES: readonly Mode[] = ['light', 'dark', 'auto']
const MOTIONS: readonly Motion[] = ['full', 'calm', 'off']

export const DEFAULT_PREFERENCES: Preferences = { mode: 'auto', background: 'sky', motion: 'full' }

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback
}

export function sanitizePreferences(input: unknown): Preferences {
  const source: Record<string, unknown> =
    typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}

  const mode = pick(source.mode, MODES, DEFAULT_PREFERENCES.mode)
  const motion = pick(source.motion, MOTIONS, DEFAULT_PREFERENCES.motion)
  // Data from before 2026-12-31 has `palette` (and maybe `customColor`) instead: those are ignored, so it starts with the sky.
  const background = pick(source.background, BACKGROUND_IDS, DEFAULT_PREFERENCES.background)
  return { mode, background, motion }
}
