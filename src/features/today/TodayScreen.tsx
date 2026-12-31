import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { useWideLayout } from '../../hooks/useLayout'
import { useLinger } from '../../hooks/useLinger'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { DoneButton } from '../../ui/DoneButton/DoneButton'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { UndoNotice } from '../../ui/UndoNotice/UndoNotice'
import { useUndo } from '../../ui/UndoNotice/useUndo'
import styles from './TodayScreen.module.css'
import { TodayDashboard } from './TodayDashboard'
import { AnimatedClock, ClassRow, WhenLabel } from './TodayParts'
import { useToday, type TodayView, type UpcomingStrip } from './useToday'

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
      <Reveal as="p" index={3} className={styles.place}>
        {next.meeting.room && (
          <span>
            כיתה <bdi className="mono">{next.meeting.room}</bdi>
          </span>
        )}
        {next.meeting.building && (
          <span>
            בניין <bdi className="mono">{next.meeting.building}</bdi>
          </span>
        )}
      </Reveal>
    </section>
  )
}

/** The nearest deadline. An assignment can be marked as submitted right here; an exam only leads to its screen. */
function Strip({ strip, done, onToggle }: { strip: UpcomingStrip; done: boolean; onToggle: () => void }) {
  return (
    <div className={styles.strip}>
      {strip.kind === 'assignment' ? (
        <DoneButton done={done} onToggle={onToggle} />
      ) : (
        <span className={styles.stripBar} style={{ '--c': strip.color } as CSSProperties} aria-hidden="true" />
      )}
      <Link to={strip.to} className={styles.stripLink} data-done={done}>
        <span className={styles.stripText}>
          <span className={styles.stripTitle}>{strip.title}</span>
          <span className={styles.stripKicker}>
            {strip.kind === 'exam' ? 'המבחן הקרוב' : `ההגשה הקרובה · ${strip.courseName}`}
          </span>
        </span>
        <span className={styles.stripDays} data-urgent={strip.urgent}>
          {done ? 'הוגש' : <DaysLeft days={strip.days} />}
        </span>
      </Link>
    </div>
  )
}

/**
 * The nearest deadline, with a short memory: an assignment that was just marked as submitted stays for a moment
 * (the spark plays, a slip can be undone) before the next deadline takes its place.
 */
function NearestDeadline({ upcoming }: { upcoming: UpcomingStrip | null }) {
  const { dispatch } = useAppData()
  const { held, hold, release, locked } = useLinger()
  const { marked, offer, clear } = useUndo()
  const [submitted, setSubmitted] = useState<UpcomingStrip | null>(null)

  const lingering = submitted && held.includes(submitted.id) ? submitted : null
  const strip = lingering ?? upcoming
  const undo = marked && (
    <UndoNotice
      title={marked.title}
      onUndo={() => {
        dispatch({ type: 'toggleAssignment', id: marked.id })
        release(marked.id)
        clear()
      }}
    />
  )
  if (!strip) return undo

  const toggle = (): void => {
    if (locked) return
    dispatch({ type: 'toggleAssignment', id: strip.id })
    if (lingering) {
      release(strip.id)
      clear()
    } else {
      setSubmitted(strip)
      hold(strip.id)
      offer(strip)
    }
  }
  return (
    <>
      <Strip key={strip.id} strip={strip} done={lingering !== null} onToggle={toggle} />
      {undo}
    </>
  )
}

function classesCount(count: number): string {
  return count === 1 ? 'שיעור אחד' : `${count} שיעורים`
}

/** Home screen: the next class big, today's remaining classes, the nearest deadline. */
export function TodayScreen() {
  const today = useToday()
  const wide = useWideLayout()
  if (wide) return <TodayDashboard today={today} />
  const emptyMessage = today.classesToday === 0 ? 'אין שיעורים היום' : 'אין עוד שיעורים היום'

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <p className={styles.date}>{today.dateLabel}</p>
      </header>
      <Hero next={today.next} />
      <section className={styles.day} aria-labelledby="today-title">
        <div className={styles.dayHead}>
          <h2 id="today-title" className={styles.dayTitle}>היום</h2>
          {today.classesToday > 0 && <span className={styles.count}>{classesCount(today.classesToday)}</span>}
        </div>
        {today.rows.length > 0 ? (
          <ul className={styles.list} aria-label="שיעורי היום">
            {today.rows.map((row, index) => (
              <ClassRow key={`${row.meeting.courseId}-${row.meeting.start}`} index={index} plain {...row} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{emptyMessage}</p>
        )}
        <NearestDeadline upcoming={today.upcoming} />
        <SampleBadge />
      </section>
    </div>
  )
}
