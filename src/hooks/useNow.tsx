// The app's single clock. Every countdown reads `useNow()`, so they all tick together.
// Real mode: updates once a minute and whenever the app comes back to the foreground
// (a PWA on iPhone is frozen in the background, so the minute timer alone would show stale times).
// Test mode: pass `value` to freeze time.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const TICK_MS = 60_000

const NowContext = createContext<Date | null>(null)

interface NowProviderProps {
  /** Freezes the clock at this moment (for tests). Omit for the real clock. */
  value?: Date
  children: ReactNode
}

export function NowProvider({ value, children }: NowProviderProps) {
  const [ticking, setTicking] = useState(() => new Date())

  useEffect(() => {
    if (value !== undefined) return
    const refresh = () => setTicking(new Date())
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const timer = setInterval(refresh, TICK_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [value])

  return <NowContext.Provider value={value ?? ticking}>{children}</NowContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hook belong together
export function useNow(): Date {
  const now = useContext(NowContext)
  if (now === null) throw new Error('useNow must be used inside NowProvider')
  return now
}
