import { useEffect, useMemo } from 'react'
import { browserEnvironment, syncReminders, type PushEnvironment } from '../data/pushSync'
import { useAppData } from '../data/store'

/** How long the assignments must stay unchanged before they are sent: a burst of edits becomes one upload. */
export const SYNC_DEBOUNCE_MS = 2000

/**
 * Keeps the reminders server in step with the assignments: shortly after the app opens and after every change.
 * Does nothing unless the user turned reminders on (syncReminders checks that), so it is safe to mount everywhere.
 */
export function useReminderSync(providedEnv?: PushEnvironment): void {
  const { data } = useAppData()
  const env = useMemo(() => providedEnv ?? browserEnvironment(), [providedEnv])
  const { assignments } = data

  useEffect(() => {
    const timer = setTimeout(() => {
      void syncReminders(env, assignments)
    }, SYNC_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [env, assignments])
}
