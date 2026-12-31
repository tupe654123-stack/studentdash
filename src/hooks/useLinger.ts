import { useCallback, useEffect, useRef, useState } from 'react'

/** How long a row that was just marked as submitted stays in place, so the spark is seen and a slip can be undone. */
export const LINGER_MS = 1600

/** Remembers ids for a short while after `hold(id)`. `release(id)` forgets one at once. */
export function useLinger(ms: number = LINGER_MS) {
  const [held, setHeld] = useState<readonly string[]>([])
  const timers = useRef(new Map<string, number>())

  const release = useCallback((id: string) => {
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setHeld((ids) => ids.filter((other) => other !== id))
  }, [])

  const hold = useCallback(
    (id: string) => {
      window.clearTimeout(timers.current.get(id))
      timers.current.set(id, window.setTimeout(() => release(id), ms))
      setHeld((ids) => (ids.includes(id) ? ids : [...ids, id]))
    },
    [ms, release],
  )

  useEffect(() => {
    const running = timers.current
    return () => running.forEach((timer) => window.clearTimeout(timer))
  }, [])

  return { held, hold, release }
}
