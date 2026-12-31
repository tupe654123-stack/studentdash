import { useCallback, useEffect, useState } from 'react'

const UNDO_MS = 6000

interface Marked {
  id: string
  title: string
}

/** Remembers the assignment that was marked last, for as long as the notice offers to take it back. */
export function useUndo() {
  const [marked, setMarked] = useState<Marked | null>(null)
  useEffect(() => {
    if (!marked) return
    const timer = window.setTimeout(() => setMarked(null), UNDO_MS)
    return () => window.clearTimeout(timer)
  }, [marked])
  return { marked, offer: setMarked, clear: useCallback(() => setMarked(null), []) }
}
