import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useCountUp } from '../../hooks/useCountUp'
import { formatMinutes } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from './TodayScreen.module.css'
import { useToday, type TodayRow, type TodayView, type UpcomingStrip } from './useToday'

type NextClassView = NonNullable<TodayView['next']>

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/** The start time that counts up from 00:00 to the real time when the screen opens. */
function AnimatedClock({ start }: { start: string }) {
  const [hours, minutes] = start.split(':').map(Number)
  const counted = useCountUp(hours * 60 + minutes, { ms: 1100, delayMs: 250 })
  return (
    <bdi>
      {twoDigits(Math.floor(counted / 60))}:{twoDigits(counted % 60)}
    </bdi>
  )
}

/** "בעוד 42 דקות" (counts up when the class is later today), or "מחר" / the weekday. */
function WhenLabel({ next }: { next: NextClassView }) {
  const counted = useCountUp(next.minutesAway ?? 0, { ms: 1100, delayMs: 250 })
  if (next.minutesAway === null) return <>{next.whenLabel}</>
  return <>בעוד {formatMinutes(counted)}</>
}

function Hero({ next }: { next: TodayView['next'] }) {
  if (!next) {
    return (
      <section className={styles.hero} aria-label="השיעור הבא">
        <Reveal as="p" index={0} className={styles.kicker}>
          אין שיעורים קרובים
        </Reveal>
      </section>
    )
  }
  return (
    <section className={styles.hero} aria-label="השיעור הבא">
      <Reveal as="p" index={0} className={styles.kicker}>
        השיעור הבא, <WhenLabel next={next} />
      </Reveal>
      <Reveal as="p" index={1} className={`${styles.time} mono`}>
        <AnimatedClock start={next.meeting.start} />
      </Reveal>
      <Reveal as="h1" index={2} className={styles.course}>
        {next.course.name}
      </Reveal>
      <Reveal index={3} className={styles.chips}>
        <span className={styles.chip}>
          כיתה <bdi>{next.meeting.room}</bdi>
        </span>
        <span className={styles.chip}>
          בניין <bdi className="mono">{next.meeting.building}</bdi>
        </span>
      </Reveal>
    </section>
  )
}

function ClassRow({ meeting, course, index }: TodayRow & { index: number }) {
  return (
    <ListRow color={course.color} revealIndex={5 + index}>
      <div className={`${styles.times} mono`}>
        <bdi>{meeting.start}</bdi>
        <bdi className={styles.endTime}>{meeting.end}</bdi>
      </div>
      <div className={styles.rowText}>
        <span className={styles.rowName}>{course.name}</span>
        <span className={styles.rowRoom}>
          כיתה <bdi>{meeting.room}</bdi>
        </span>
      </div>
      <span className={`${styles.building} mono`} aria-label={`בניין ${meeting.building}`}>
        <bdi>{meeting.building}</bdi>
      </span>
    </ListRow>
  )
}

function Strip({ strip }: { strip: UpcomingStrip }) {
  return (
    <Link to={strip.to} className={`${styles.strip} press`} style={{ '--c': strip.color } as CSSProperties}>
      <span className={styles.stripBar} aria-hidden="true" />
      <span className={styles.stripText}>
        <span className={styles.stripKicker}>
          {strip.kind === 'exam' ? 'המבחן הקרוב' : 'ההגשה הקרובה'} · <span className="mono">{strip.courseCode}</span>
        </span>
        <span className={styles.rowName}>{strip.title}</span>
      </span>
      <span className={styles.stripDays}>{strip.daysLabel}</span>
    </Link>
  )
}

function classesCount(count: number): string {
  return count === 1 ? 'שיעור אחד' : `${count} שיעורים`
}

/** Home screen: the next class big, today's remaining classes, the nearest deadline. */
export function TodayScreen() {
  const today = useToday()
  const emptyMessage = today.classesToday === 0 ? 'אין שיעורים היום' : 'אין עוד שיעורים היום'

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <p className={styles.date}>{today.dateLabel}</p>
      </header>
      <Hero next={today.next} />
      <Sheet top={376} revealIndex={4}>
        <div className={styles.sheetHead}>
          <h2 className={styles.sheetTitle}>היום</h2>
          {today.classesToday > 0 && <span className={styles.count}>{classesCount(today.classesToday)}</span>}
        </div>
        {today.rows.length > 0 ? (
          <ul className={styles.list} aria-label="שיעורי היום">
            {today.rows.map((row, index) => (
              <ClassRow key={`${row.meeting.courseId}-${row.meeting.start}`} index={index} {...row} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{emptyMessage}</p>
        )}
        {today.upcoming && <Strip strip={today.upcoming} />}
        <SampleBadge />
      </Sheet>
    </div>
  )
}
