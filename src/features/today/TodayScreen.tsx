import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from './TodayScreen.module.css'
import { useToday, type TodayRow, type UpcomingStrip } from './useToday'

function Hero({ next }: Pick<ReturnType<typeof useToday>, 'next'>) {
  if (!next) {
    return (
      <section className={styles.hero} aria-label="השיעור הבא">
        <p className={styles.kicker}>אין שיעורים קרובים</p>
      </section>
    )
  }
  return (
    <section className={styles.hero} aria-label="השיעור הבא">
      <p className={styles.kicker}>השיעור הבא, {next.whenLabel}</p>
      <p className={`${styles.time} mono`}>
        <bdi>{next.meeting.start}</bdi>
      </p>
      <h1 className={styles.course}>{next.course.name}</h1>
      <div className={styles.chips}>
        <span className={styles.chip}>
          כיתה <bdi>{next.meeting.room}</bdi>
        </span>
        <span className={styles.chip}>
          בניין <bdi className="mono">{next.meeting.building}</bdi>
        </span>
      </div>
    </section>
  )
}

function ClassRow({ meeting, course }: TodayRow) {
  return (
    <ListRow color={course.color}>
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
      <Sheet top={376}>
        <div className={styles.sheetHead}>
          <h2 className={styles.sheetTitle}>היום</h2>
          {today.classesToday > 0 && <span className={styles.count}>{classesCount(today.classesToday)}</span>}
        </div>
        {today.rows.length > 0 ? (
          <ul className={styles.list} aria-label="שיעורי היום">
            {today.rows.map((row) => (
              <ClassRow key={`${row.meeting.courseId}-${row.meeting.start}`} {...row} />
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
