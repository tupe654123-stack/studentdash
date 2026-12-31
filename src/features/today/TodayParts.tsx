import { useCountUp } from '../../hooks/useCountUp'
import { formatMinutes } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import styles from './TodayScreen.module.css'
import type { TodayRow, TodayView } from './useToday'

export type NextClassView = NonNullable<TodayView['next']>

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/** The start time that counts up from 00:00 to the real time when the screen opens. */
export function AnimatedClock({ start }: { start: string }) {
  const [hours, minutes] = start.split(':').map(Number)
  const counted = useCountUp(hours * 60 + minutes, { ms: 1100, delayMs: 250 })
  return (
    <bdi>
      {twoDigits(Math.floor(counted / 60))}:{twoDigits(counted % 60)}
    </bdi>
  )
}

/** "בעוד 42 דקות" (counts up when the class is later today), or "מחר" / the weekday. */
export function WhenLabel({ next }: { next: NextClassView }) {
  const counted = useCountUp(next.minutesAway ?? 0, { ms: 1100, delayMs: 250 })
  if (next.minutesAway === null) return <>{next.whenLabel}</>
  return <>בעוד {formatMinutes(counted)}</>
}

export function ClassRow({ meeting, course, index, plain }: TodayRow & { index: number; plain?: boolean }) {
  return (
    <ListRow color={course.color} revealIndex={5 + index} plain={plain}>
      <div className={`${styles.times} mono`}>
        <bdi>{meeting.start}</bdi>
        <bdi className={styles.endTime}>{meeting.end}</bdi>
      </div>
      <div className={styles.rowText}>
        <span className={styles.rowName}>{course.name}</span>
        {meeting.room && (
          <span className={styles.rowRoom}>
            כיתה <bdi>{meeting.room}</bdi>
          </span>
        )}
      </div>
      {meeting.building && (
        <span className={`${plain ? styles.buildingPlain : styles.building} mono`} aria-label={`בניין ${meeting.building}`}>
          <bdi>{meeting.building}</bdi>
        </span>
      )}
    </ListRow>
  )
}

