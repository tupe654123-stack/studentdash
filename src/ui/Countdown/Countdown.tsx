import { useCountUp } from '../../hooks/useCountUp'
import { calendarDaysBetween } from '../../domain/time'
import { formatDaysLeft } from '../format'
import styles from './Countdown.module.css'

/** From this many days or fewer the countdown turns the "urgent" color. */
const URGENT_DAYS = 2

interface CountdownProps {
  target: Date
  now: Date
  /** Wait this long before the number starts counting up (milliseconds). */
  delayMs?: number
}

/** Calendar days until `target`: a big number with "ימים" that counts up, or the words "היום" / "מחר". */
export function Countdown({ target, now, delayMs = 400 }: CountdownProps) {
  const days = calendarDaysBetween(now, target)
  const asNumber = days >= 2
  const counted = useCountUp(asNumber ? days : 0, { delayMs })
  return (
    <div className={styles.countdown} data-urgent={days <= URGENT_DAYS}>
      <span className={`${styles.value} mono`}>{asNumber ? counted : formatDaysLeft(days)}</span>
      {asNumber && <span className={styles.unit}>ימים</span>}
    </div>
  )
}
