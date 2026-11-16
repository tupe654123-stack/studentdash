import { useAppData } from '../../data/store'
import { upcomingExams } from '../../domain/exams'
import { atTime, parseLocalDate } from '../../domain/time'
import { useNow } from '../../hooks/useNow'
import { Countdown } from '../../ui/Countdown/Countdown'
import { formatDateHeading } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from './ExamsScreen.module.css'

const MOED_LABEL = { A: 'מועד א׳', B: 'מועד ב׳' } as const

function examsSummary(count: number): string {
  if (count === 0) return 'אין מבחנים קרובים'
  return count === 1 ? 'מבחן אחד קרוב' : `${count} מבחנים קרובים`
}

/** Upcoming exams, soonest first, each with a countdown in calendar days. */
export function ExamsScreen() {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const exams = upcomingExams(data.exams, now).flatMap((exam) => {
    const course = courseById.get(exam.courseId)
    return course ? [{ exam, course }] : []
  })

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="לוח מבחנים" title="מבחנים" subtitle={examsSummary(exams.length)} />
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
                  {(exam.room || exam.building) && (
                    <span className={styles.sub}>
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
                {exam.moed && <span className={styles.moed}>{MOED_LABEL[exam.moed]}</span>}
              </ListRow>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>אין מבחנים קרובים</p>
        )}
        <SampleBadge />
      </Sheet>
    </div>
  )
}
