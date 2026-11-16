// The "working" state of the app: a notice board that anything can write to ("I'm building the exams
// board") and only the small dock orb and the navigation light read. The big background orb never does.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { ORB_TIMING } from '../ui/orb/orbTiming'

export interface ActivityValue {
  working: boolean
  /** What the app is doing now, in Hebrew (the newest activity's label). */
  label: string
  /**
   * Announce that work started. Returns a function to call when it is done.
   * The app keeps looking "busy" for at least `minMs` even if the work finishes sooner.
   */
  begin: (label: string, minMs?: number) => () => void
}

interface Entry {
  id: number
  label: string
}

/** Outside the provider nothing is ever busy, so shared components still work in isolation. */
const IDLE: ActivityValue = { working: false, label: '', begin: () => () => {} }
const ActivityContext = createContext<ActivityValue>(IDLE)

export function ActivityProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const nextId = useRef(0)

  const begin = useCallback((label: string, minMs: number = ORB_TIMING.routeWorkMs) => {
    const id = ++nextId.current
    const startedAt = Date.now()
    setEntries((current) => [...current, { id, label }])
    let ended = false
    return () => {
      if (ended) return
      ended = true
      const wait = Math.max(0, minMs - (Date.now() - startedAt))
      // These timers are never cancelled on purpose: they only remove an entry, which is harmless after the
      // provider is gone, and cancelling them in a cleanup would leave an entry stuck when React (StrictMode)
      // runs an effect twice in development.
      window.setTimeout(() => setEntries((current) => current.filter((entry) => entry.id !== id)), wait)
    }
  }, [])

  const value = useMemo<ActivityValue>(
    () => ({ working: entries.length > 0, label: entries[entries.length - 1]?.label ?? '', begin }),
    [entries, begin],
  )
  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hooks belong together
export function useActivity(): ActivityValue {
  return useContext(ActivityContext)
}

function labelForPath(pathname: string): string {
  if (pathname.startsWith('/courses')) return 'טוען קורסים'
  if (pathname.startsWith('/tasks')) return 'מסדר מטלות'
  if (pathname.startsWith('/exams')) return 'בונה את לוח המבחנים'
  if (pathname.startsWith('/settings')) return 'טוען הגדרות'
  return 'בונה את היום'
}

/** Makes the orb pulse briefly every time the user moves to another screen. Call it once, inside the router. */
// eslint-disable-next-line react-refresh/only-export-components -- the provider and its hooks belong together
export function useRouteActivity(): void {
  const { pathname } = useLocation()
  const { begin } = useActivity()
  useEffect(() => {
    begin(labelForPath(pathname))() // begin and end at once: it stays busy for the minimum time
  }, [pathname, begin])
}
