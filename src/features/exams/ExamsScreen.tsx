import { useState } from 'react'
import { useAppData } from '../../data/store'
import { examDaysLeft, pastExams, upcomingExams } from '../../domain/exams'
import { atTime, parseLocalDate } from '../../domain/time'
import type { Exam } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { Countdown } from '../../ui/Countdown/Countdown'
import { EditButton } from '../../ui/EditButton/EditButton'
import { formatDateHeading, formatDaysLeft } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import { ExamDialog } from './ExamDialog'
import styles from './ExamsScreen.module.css'

const MOED_LABEL = { A: 'מועד א׳', B: 'מועד ב׳' } as const

function examsSummary(count: number): string {
  if (count === 0) return 'אין מבחנים קרובים'
  return count === 1 ? 'מבחן אחד קרוב' : `${count} מבחנים קרובים`
}

/** Upcoming exams, soonest first, each with a countdown in calendar days. Past ones are listed below, so a wrong date can be fixed. */
export function ExamsScreen() {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const withCourse = (exam: Exam) => {
    const course = courseById.get(exam.courseId)
    return course ? [{ exam, course }] : []
  }
  const exams = upcomingExams(data.exams, now).flatMap(withCourse)
  const past = pastExams(data.exams, now).flatMap(withCourse)
  /** The open form: none, a new exam (no `exam`), or the exam being edited. */
  const [editing, setEditing] = useState<{ exam?: Exam } | null>(null)

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="לוח מבחנים" title="מבחנים" subtitle={examsSummary(exams.length)} />
      <div className={styles.bar}>
        <button type="button" className={styles.barButton} onClick={() => setEditing({})}>
          הוספת מבחן
        </button>
      </div>
      <Sheet top={300} revealIndex={3}>
        {exams.length > 0 ? (
          <ul className={styles.list} aria-label="מבחנים">
            {exams.map(({ exam, course }, index) => (
              <ListRow key={exam.id} color={course.color} revealIndex={4 + index}>
                <Countdown
                  target={atTime(parseLocalDate(exam.date), exam.start ?? '00:00')}
                  now={now}
                  delayMs={500 + index * 160}
                />
                <div className={styles.text}>
                  <span className={styles.name}>
                    <span className={`${styles.code} mono`}>{course.code}</span> {course.name}
                  </span>
                  <span className={styles.sub}>
                    {formatDateHeading(parseLocalDate(exam.date))}
                    {exam.start && (
                      <>
                        {' · '}
                        <bdi className="mono">{exam.start}</bdi>
                      </>
                    )}
                  </span>
                  {(exam.moed || exam.room || exam.building) && (
                    <span className={styles.sub}>
                      {exam.moed && MOED_LABEL[exam.moed]}
                      {exam.moed && (exam.room || exam.building) && ' · '}
                      {exam.room && (
                        <>
                          כיתה <bdi>{exam.room}</bdi>
                        </>
                      )}
                      {exam.room && exam.building && ' · '}
                      {exam.building && (
                        <>
                          בניין <bdi className="mono">{exam.building}</bdi>
                        </>
                      )}
                    </span>
                  )}
                </div>
                <EditButton label={`עריכת המבחן ב${course.name}`} onClick={() => setEditing({ exam })} />
              </ListRow>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>אין מבחנים קרובים</p>
        )}
        {past.length > 0 && (
          <>
            <h2 className={styles.sectionTitle}>מבחנים שעברו</h2>
            <ul className={styles.list} aria-label="מבחנים שעברו">
              {past.map(({ exam, course }, index) => (
                <ListRow key={exam.id} color={course.color} revealIndex={4 + exams.length + index}>
                  <div className={styles.text}>
                    <span className={styles.name}>
                      <span className={`${styles.code} mono`}>{course.code}</span> {course.name}
                    </span>
                    <span className={styles.sub}>
                      {formatDateHeading(parseLocalDate(exam.date))}
                      {exam.moed && ` · ${MOED_LABEL[exam.moed]}`}
                    </span>
                  </div>
                  <span className={styles.days}>{formatDaysLeft(examDaysLeft(exam, now))}</span>
                  <EditButton label={`עריכת המבחן ב${course.name}`} onClick={() => setEditing({ exam })} />
                </ListRow>
              ))}
            </ul>
          </>
        )}
        <SampleBadge />
      </Sheet>
      {editing && <ExamDialog exam={editing.exam} onClose={() => setEditing(null)} />}
    </div>
  )
}
