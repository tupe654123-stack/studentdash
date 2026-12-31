import { CountUp } from '../CountUp/CountUp'
import { formatDaysLeft } from '../format'

/** "היום", "מחר" or "בעוד 35 ימים". The number counts up from 0 when the screen opens, like the clock on Today. */
export function DaysLeft({ days }: { days: number }) {
  const number = Math.abs(days)
  const text = formatDaysLeft(days)
  const [before, after] = text.split(String(number))
  if (after === undefined) return <>{text}</>
  return (
    <>
      {before}
      <CountUp value={number} />
      {after}
    </>
  )
}
