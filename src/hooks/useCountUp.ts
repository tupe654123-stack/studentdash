// A number that counts up from 0 to its target (the clock on Today, the days on Exams).
// "Ease out": it starts fast and slows down gently at the end. Motion "off" shows the target at once.
import { useEffect, useRef, useState } from 'react'
import { useMotion } from './useAppearance'

/** Slows down less, so a small number shows every step on its way. */
const easeOutQuad = (t: number): number => 1 - (1 - t) ** 2
const easeOutQuart = (t: number): number => 1 - Math.pow(1 - t, 4)

interface CountUpOptions {
  /** How long the count takes in full motion (calm motion takes half). Default 1000 ms. */
  ms?: number
  /** Wait this long before starting. Default 0. */
  delayMs?: number
  /** A more even climb, for small numbers. The default races first and slows down a lot, which suits a clock. */
  even?: boolean
}

export function useCountUp(target: number, options: CountUpOptions = {}): number {
  const { ms = 1000, delayMs = 0, even = false } = options
  const motion = useMotion()
  const [shown, setShown] = useState(0)
  // What is on screen now: a new target (the minutes tick every minute) counts from here, not back from zero.
  const shownRef = useRef(0)

  useEffect(() => {
    if (motion === 'off') return
    const duration = motion === 'calm' ? ms / 2 : ms
    const from = shownRef.current
    let frame = 0
    // Set by the first frame, so a phone that is busy opening the screen does not skip the start of the count.
    let startedAt: number | undefined
    const ease = even ? easeOutQuad : easeOutQuart
    const step = (now: number) => {
      startedAt ??= now
      const progress = Math.min(1, (now - startedAt) / duration)
      shownRef.current = Math.round(from + (target - from) * ease(progress))
      setShown(shownRef.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(step)
    }, delayMs)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [target, motion, ms, delayMs, even])

  return motion === 'off' ? target : shown
}
