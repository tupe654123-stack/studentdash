import { useCountUp } from '../../hooks/useCountUp'
import { formatDaysLeft } from '../format'

/**
 * "היום", "מחר" or "בעוד 35 ימים". The number counts up from 0 when the screen opens, like the clock on Today;
 * a later change counts on from the number already shown. Its place is as wide as the final number, so nothing moves.
 */
export function DaysLeft({ days }: { days: number }) {
  const number = Math.abs(days)
  const counted = useCountUp(number, { ms: 1100, delayMs: 250 })
  const text = formatDaysLeft(days)
  const [before, after] = text.split(String(number))
  if (after === undefined) return <>{text}</>
  return (
    <>
      {before}
      <span style={{ display: 'inline-block', minWidth: `${String(number).length}ch`, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{counted}</span>
      {after}
    </>
  )
}
