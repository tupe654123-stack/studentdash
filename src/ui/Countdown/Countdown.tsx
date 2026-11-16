import { calendarDaysBetween } from '../../domain/time'
import { formatDaysLeft } from '../format'
import styles from './Countdown.module.css'

/** From this many days or fewer the countdown turns the "urgent" color. */
const URGENT_DAYS = 2

interface CountdownProps {
  target: Date
  now: Date
}

/** Calendar days until `target`: a big number with "ימים", or the words "היום" / "מחר". */
export function Countdown({ target, now }: CountdownProps) {
  const days = calendarDaysBetween(now, target)
  const asNumber = days >= 2
  return (
    <div className={styles.countdown} data-urgent={days <= URGENT_DAYS}>
      <span className={`${styles.value} mono`}>{asNumber ? days : formatDaysLeft(days)}</span>
      {asNumber && <span className={styles.unit}>ימים</span>}
    </div>
  )
}
