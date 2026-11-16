// Applies the saved look to the whole page: light/dark (or "auto", following the phone),
// the palette colours, and the browser bar colour. Other components read the result with useAppearance().
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useAppData } from '../data/store'
import { THEME_COLOR, paletteColors, readableAccent, resolveTheme, type Palette, type Theme } from '../domain/theme'
import type { Motion } from '../domain/types'

export interface AppearanceValue {
  theme: Theme
  colors: Palette
  /** The motion level actually used: the saved choice, or "off" if the phone asks for reduced motion and the choice is still "full". */
  motion: Motion
  /** True when no animation should run at all. */
  reducedMotion: boolean
}

const AppearanceContext = createContext<AppearanceValue | null>(null)

/** Reads a media query (like "is the phone in dark mode") and re-renders when it changes. */
function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  )
}

/** Puts the theme, motion level, palette colours and browser bar colour on the page. */
function applyAppearance(root: HTMLElement, theme: Theme, colors: Palette, motion: Motion): void {
  root.dataset.theme = theme
  root.dataset.motion = motion // CSS (styles/motion/off.css) stops every animation when this is "off"
  colors.forEach((color, index) => root.style.setProperty(`--p${index + 1}`, color))
  root.style.setProperty('--kick', readableAccent(colors[0], theme)) // small accent text must stay readable
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { data } = useAppData()
  const { mode, palette, customColor, motion: chosenMotion } = data.preferences
  const systemDark = useMedia('(prefers-color-scheme: dark)')
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)')

  const theme = resolveTheme(mode, systemDark)
  const colors = useMemo(() => paletteColors({ mode, palette, customColor, motion: chosenMotion }), [mode, palette, customColor, chosenMotion])
  const motion: Motion = chosenMotion === 'full' && systemReduced ? 'off' : chosenMotion

  useEffect(() => applyAppearance(document.documentElement, theme, colors, motion), [theme, colors, motion])

  const value = useMemo(() => ({ theme, colors, motion, reducedMotion: motion === 'off' }), [theme, colors, motion])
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
