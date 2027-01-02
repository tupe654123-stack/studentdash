import { useEffect, useMemo, useRef, useState } from 'react'
import { isStale, loadCalendar, localMinute, readCalendar, saveCalendar, watchSavedCalendar } from '../data/calendarSync'
import { browserEnvironment, type PushEnvironment } from '../data/pushSync'
import { useAppData } from '../data/store'

/** Coming back to the app reads the calendar again only after this long. */
export const CALENDAR_SYNC_PAUSE_MS = 10 * 60 * 1000
/** After the college's site did not answer, coming back tries again sooner. Without a connection there is no pause at all. */
export const CALENDAR_RETRY_MS = 60 * 1000

/**
 * Reads the connected college calendar when the app opens, when the user comes back to it and when the connection returns.
 * A failure changes no data. Returns when the calendar was last read, if reading fails and that was too long ago to rely on.
 */
export function useCalendarSync(providedEnv?: PushEnvironment): number | undefined {
  const { dispatch } = useAppData()
  const env = useMemo(() => providedEnv ?? browserEnvironment(), [providedEnv])
  const nextTry = useRef(-Infinity)
  const [staleSince, setStaleSince] = useState<number>()

  useEffect(() => {
    async function sync(): Promise<void> {
      const calendar = loadCalendar(env)
      if (!calendar) setStaleSince(undefined)
      if (!calendar || document.visibilityState === 'hidden' || env.now() < nextTry.current) return
      nextTry.current = env.now() + CALENDAR_SYNC_PAUSE_MS
      const reading = await readCalendar(env, calendar.link)
      // Disconnected or replaced while the answer was on its way: leave it alone.
      if (loadCalendar(env)?.link !== calendar.link) return
      if (reading.ok) {
        dispatch({ type: 'syncCalendar', found: reading.found, now: localMinute(env.now()) })
        saveCalendar(env, { link: calendar.link, syncedAt: env.now() })
        setStaleSince(undefined)
      } else {
        nextTry.current = env.now() + (reading.reason === 'offline' ? 0 : CALENDAR_RETRY_MS)
        setStaleSince(isStale(calendar, env.now()) ? calendar.syncedAt : undefined)
      }
      await watchSavedCalendar(env)
    }
    const onChange = (): void => void sync()
    onChange()
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('online', onChange)
    return () => {
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('online', onChange)
    }
  }, [env, dispatch])

  return staleSince
}
