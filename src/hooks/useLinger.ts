import { useCallback, useEffect, useRef, useState } from 'react'

/** How long the folding of a marked row takes (the animation in TaskRow.module.css). */
export const FOLD_MS = 340
/** How long a row that was just marked as submitted stays, so the spark is seen and a slip can be undone. Counted from the last mark. */
export const LINGER_MS = 1600
/** After the rows moved, a press is ignored for this long: the finger may still aim at what was there before. */
export const SETTLE_MS = 500

type Phase = 'still' | 'folding' | 'settling'

/**
 * Remembers ids for a short while after `hold(id)`. `release(id)` forgets one at once.
 * Every mark starts the wait again for all of them, so nothing moves while the student is still marking. `folding` is true while the
 * rows leave, and `locked` until a moment after: rows have moved under the finger, so a press must not mark anything.
 */
export function useLinger(ms: number = LINGER_MS) {
  const [held, setHeld] = useState<readonly string[]>([])
  const [phase, setPhase] = useState<Phase>('still')
  const timer = useRef<number | undefined>(undefined)

  const wait = useCallback((delay: number, then: () => void) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(then, delay)
  }, [])

  const hold = useCallback(
    (id: string) => {
      setHeld((ids) => (ids.includes(id) ? ids : [...ids, id]))
      setPhase('still')
      wait(ms - FOLD_MS, () => {
        setPhase('folding')
        wait(FOLD_MS, () => {
          setHeld([])
          setPhase('settling')
          wait(SETTLE_MS, () => setPhase('still'))
        })
      })
    },
    [ms, wait],
  )

  const release = useCallback((id: string) => setHeld((ids) => ids.filter((other) => other !== id)), [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { held, hold, release, folding: phase === 'folding', locked: phase !== 'still' }
}
