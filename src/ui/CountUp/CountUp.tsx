import { useContext } from 'react'
import { useCountUp } from '../../hooks/useCountUp'
import { RevealDelay } from '../Reveal/revealDelay'

/** The same wait as the clock on Today, for a number that is on screen from the start. */
const FIRST_WAIT_MS = 250
/** Inside a Reveal: the time it takes the number to be clear enough to read. */
const FADE_IN_MS = 200

/**
 * A small number (days left) that climbs from 0 when it appears. It waits until its row can be seen, and climbs
 * evenly enough to show every number on the way. Its place is as wide as the final number, so nothing moves.
 */
export function CountUp({ value }: { value: number }) {
  const delayMs = Math.max(FIRST_WAIT_MS, useContext(RevealDelay) + FADE_IN_MS)
  const counted = useCountUp(value, { ms: 1400, delayMs, even: true })
  return (
    <span style={{ display: 'inline-block', minWidth: `${String(value).length}ch`, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{counted}</span>
  )
}
