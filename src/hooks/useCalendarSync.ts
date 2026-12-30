import { useEffect, useMemo, useRef } from 'react'
import { loadCalendar, localMinute, readCalendar, saveCalendar, watchSavedCalendar } from '../data/calendarSync'
import { browserEnvironment, type PushEnvironment } from '../data/pushSync'
import { useAppData } from '../data/store'

/** Coming back to the app reads the calendar again only after this long. */
export const CALENDAR_SYNC_PAUSE_MS = 10 * 60 * 1000

/** Reads the connected college calendar when the app opens and when the user comes back to it. A failure changes nothing. */
export function useCalendarSync(providedEnv?: PushEnvironment): void {
  const { dispatch } = useAppData()
  const env = useMemo(() => providedEnv ?? browserEnvironment(), [providedEnv])
  const lastTry = useRef(-Infinity)

  useEffect(() => {
    async function sync(): Promise<void> {
      const calendar = loadCalendar(env)
      if (!calendar || document.visibilityState === 'hidden' || env.now() - lastTry.current < CALENDAR_SYNC_PAUSE_MS) return
      lastTry.current = env.now()
      const reading = await readCalendar(env, calendar.link)
      // Disconnected or replaced while the answer was on its way: leave it alone.
      if (loadCalendar(env)?.link !== calendar.link) return
      if (reading.ok) {
        dispatch({ type: 'syncCalendar', found: reading.found, now: localMinute(env.now()) })
        saveCalendar(env, { link: calendar.link, syncedAt: env.now() })
      }
      await watchSavedCalendar(env)
    }
    const onVisible = (): void => void sync()
    onVisible()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [env, dispatch])
}
