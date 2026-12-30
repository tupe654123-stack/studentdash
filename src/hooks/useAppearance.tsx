// Applies the saved look to the whole page: light/dark (or "auto", following the phone),
// the colours of the chosen background, and the browser bar colour. Other components read the result with useAppearance().
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useAppData } from '../data/store'
import { BACKGROUNDS, type Palette } from '../domain/backgrounds'
import { THEME_COLOR, readableAccent, resolveTheme, type Theme } from '../domain/theme'
import type { BackgroundId, Motion } from '../domain/types'
import { useWideLayout } from './useLayout'
import { useMedia } from './useMedia'

export interface AppearanceValue {
  theme: Theme
  /** The theme by the light/dark/auto choice alone. Differs from `theme` only while the background is always dark. */
  chosenTheme: Theme
  background: BackgroundId
  colors: Palette
  /** The motion level actually used: the saved choice, or "off" if the phone asks for reduced motion and the choice is still "full". */
  motion: Motion
  /** True when no animation should run at all. */
  reducedMotion: boolean
}

const AppearanceContext = createContext<AppearanceValue | null>(null)

/** Puts the theme, motion level, colours, page colour and browser bar colour on the page. `surface` is what text is read on. */
function applyAppearance(root: HTMLElement, theme: Theme, colors: Palette, surface: string, motion: Motion): void {
  root.dataset.theme = theme
  root.dataset.motion = motion // CSS (styles/motion/off.css) stops every animation when this is "off"
  colors.forEach((color, index) => root.style.setProperty(`--p${index + 1}`, color))
  root.style.setProperty('--kick', readableAccent(colors[0], theme, surface)) // small accent text must stay readable
  root.style.setProperty('--page', surface)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface)
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { data } = useAppData()
  const { mode, background, motion: chosenMotion } = data.preferences
  const systemDark = useMedia('(prefers-color-scheme: dark)')
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)')

  const chosenTheme = resolveTheme(mode, systemDark)
  const { colors, surface: surfaces, alwaysDark } = BACKGROUNDS[background]
  const theme: Theme = alwaysDark ? 'dark' : chosenTheme
  const surface = useWideLayout() ? THEME_COLOR[theme] : surfaces[theme] // the wide layout has no background yet
  const motion: Motion = chosenMotion === 'full' && systemReduced ? 'off' : chosenMotion

  useEffect(() => applyAppearance(document.documentElement, theme, colors, surface, motion), [theme, colors, surface, motion])

  const value = useMemo(() => ({ theme, chosenTheme, background, colors, motion, reducedMotion: motion === 'off' }), [theme, chosenTheme, background, colors, motion])
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}

/**
 * Just the motion level. Unlike useAppearance this never throws: outside the provider (for example a
 * component rendered alone in a test) it answers "off", so nothing animates.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hooks belong together
export function useMotion(): Motion {
  return useContext(AppearanceContext)?.motion ?? 'off'
}

// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hook belong together
export function useAppearance(): AppearanceValue {
  const value = useContext(AppearanceContext)
  if (value === null) throw new Error('useAppearance must be used inside AppearanceProvider')
  return value
}
