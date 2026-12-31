import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { dueDate, sortAssignments } from '../../domain/assignments'
import { upcomingExams } from '../../domain/exams'
import { atTime, calendarDaysBetween, parseLocalDate } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { useTermView } from '../../hooks/useTermView'
import { Countdown } from '../../ui/Countdown/Countdown'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { formatDateHeading } from '../../ui/format'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import styles from './TodayDashboard.module.css'
import { AnimatedClock, ClassRow, WhenLabel } from './TodayParts'
import type { TodayView } from './useToday'

const MAX_EXAMS = 3
const MAX_TASKS = 4

interface CardProps {
  title: string
  /** Where "all of them" goes, and its spoken name (no link when the card has no full screen). */
  to?: string
  allLabel?: string
  index: number
  children: ReactNode
}

/** One glass card of the dashboard: a title, a link to the full screen, and a short list. */
function Card({ title, to, allLabel, index, children }: CardProps) {
  return (
    <Reveal index={index}>
      <section className={styles.card} aria-label={title}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>{title}</h2>
          {to && (
            <Link to={to} className={styles.all} aria-label={allLabel}>
              הכל
            </Link>
          )}
        </div>
        {children}
      </section>
    </Reveal>
  )
}

/**
 * The home screen on a tablet: everything at a glance, as a board of glass cards. The next class is big on top; below it
 * today's classes, the nearest exams, the open assignments and the courses.
 */
export function TodayDashboard({ today }: { today: TodayView }) {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const { next } = today
  const term = useTermView()

  const exams = upcomingExams(data.exams.filter(term.showsExam), now)
    .slice(0, MAX_EXAMS)
    .flatMap((exam) => {
      const course = courseById.get(exam.courseId)
      return course ? [{ exam, course }] : []
    })
  const tasks = sortAssignments(data.assignments.filter((assignment) => !assignment.done))
    .slice(0, MAX_TASKS)
    .flatMap((assignment) => {
      const course = courseById.get(assignment.courseId)
      return course ? [{ assignment, course }] : []
    })

  return (
    <div className={styles.dashboard}>
      <p className={styles.date}>{today.dateLabel}</p>

      <Reveal index={0} className={styles.heroWrap}>
        <section className={styles.hero} aria-label="השיעור הבא">
          {next ? (
            <>
              <p className={styles.kicker}>
                השיעור הבא, <WhenLabel next={next} />
              </p>
              <p className={`${styles.time} mono`}>
                <AnimatedClock start={next.meeting.start} />
              </p>
              <h1 className={styles.course}>{next.course.name}</h1>
              <div className={styles.chips}>
                {next.meeting.room && (
                  <span className={styles.chip}>
                    כיתה <bdi>{next.meeting.room}</bdi>
                  </span>
                )}
                {next.meeting.building && (
                  <span className={styles.chip}>
                    בניין <bdi className="mono">{next.meeting.building}</bdi>
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className={styles.kicker}>אין שיעורים קרובים</p>
          )}
        </section>
      </Reveal>

      <Card title="היום" index={1}>
        {today.rows.length > 0 ? (
          <ul className={styles.list} aria-label="שיעורי היום">
            {today.rows.map((row, index) => (
              <ClassRow key={`${row.meeting.courseId}-${row.meeting.start}`} index={index} {...row} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{today.classesToday === 0 ? 'אין שיעורים היום' : 'אין עוד שיעורים היום'}</p>
        )}
      </Card>

      <Card title="מבחנים" to="/exams" allLabel="כל המבחנים" index={2}>
        {exams.length > 0 ? (
          <ul className={styles.list}>
            {exams.map(({ exam, course }) => (
              <li key={exam.id} className={styles.item} style={{ '--c': course.color } as CSSProperties}>
                <Countdown target={atTime(parseLocalDate(exam.date), exam.start ?? '00:00')} now={now} />
                <span className={styles.itemText}>
                  <span className={styles.itemName}>{course.name}</span>
                  <span className={styles.itemSub}>{formatDateHeading(parseLocalDate(exam.date))}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>אין מבחנים קרובים</p>
        )}
      </Card>

      <Card title="מטלות" to="/tasks" allLabel="כל המטלות" index={3}>
        {tasks.length > 0 ? (
          <ul className={styles.list}>
            {tasks.map(({ assignment, course }) => (
              <li key={assignment.id} className={styles.item} style={{ '--c': course.color } as CSSProperties}>
                <span className={styles.itemText}>
                  <span className={styles.itemName}>{assignment.title}</span>
                  <span className={styles.itemSub}>
                    <span className="mono">{course.code}</span> · <DaysLeft days={calendarDaysBetween(now, dueDate(assignment))} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>אין מטלות פתוחות</p>
        )}
      </Card>

      <Card title="קורסים" to="/courses" allLabel="כל הקורסים" index={4}>
        <ul className={styles.list}>
          {term.courses.map((course) => (
            <li key={course.id}>
              <Link to={`/courses/${course.id}`} className={styles.courseLink} style={{ '--c': course.color } as CSSProperties}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.itemName}>{course.name}</span>
                <span className={`${styles.code} mono`}>{course.code}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <SampleBadge />
    </div>
  )
}
