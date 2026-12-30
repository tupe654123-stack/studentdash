import { useState } from 'react'
import { useAppData } from '../../data/store'
import { examDaysLeft, pastExams, upcomingExams } from '../../domain/exams'
import { parseLocalDate } from '../../domain/time'
import type { Course, Exam } from '../../domain/types'
import { useCountUp } from '../../hooks/useCountUp'
import { useNow } from '../../hooks/useNow'
import { AddButton, CalmPage, CalmRow } from '../../ui/CalmPage/CalmPage'
import { formatDateHeading, formatDaysLeft } from '../../ui/format'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ExamDialog } from './ExamDialog'
import styles from './ExamsScreen.module.css'

const MOED_LABEL = { A: 'מועד א׳', B: 'מועד ב׳' } as const

/** From this many days or fewer the big number turns warm. */
const URGENT_DAYS = 2

/** "09:00 · מועד א׳ · כיתה 204 · בניין B", with only the parts that are known. */
function ExamDetails({ exam }: { exam: Exam }) {
  return (
    <span className={styles.parts}>
      {exam.start && <bdi>{exam.start}</bdi>}
      {exam.moed && <span>{MOED_LABEL[exam.moed]}</span>}
      {exam.room && (
        <span>
          כיתה <bdi>{exam.room}</bdi>
        </span>
      )}
      {exam.building && (
        <span>
          בניין <bdi>{exam.building}</bdi>
        </span>
      )}
    </span>
  )
}

interface NextExamProps {
  exam: Exam
  course: Course
  now: Date
  onPress: () => void
}

/** The nearest exam, big: how many days are left, then what and when. */
function NextExam({ exam, course, now, onPress }: NextExamProps) {
  const days = examDaysLeft(exam, now)
  const asNumber = days >= 2
  const counted = useCountUp(asNumber ? days : 0, { delayMs: 300 })
  return (
    <button type="button" className={styles.next} onClick={onPress}>
      <Reveal as="span" index={1} className={styles.kicker}>
        {asNumber ? 'המבחן הבא, בעוד' : 'המבחן הבא'}
      </Reveal>
      <Reveal as="span" index={2} className={styles.days}>
        <span className={styles.number} data-urgent={days <= URGENT_DAYS}>
          {asNumber ? <bdi className="mono">{counted}</bdi> : formatDaysLeft(days)}
        </span>
        {asNumber && <span className={styles.unit}>ימים</span>}
      </Reveal>
      <Reveal as="span" index={3} className={styles.course}>
        {course.name}
      </Reveal>
      <Reveal as="span" index={4} className={styles.when}>
        {formatDateHeading(parseLocalDate(exam.date))}
        <ExamDetails exam={exam} />
      </Reveal>
    </button>
  )
}

/** The nearest exam big, the later ones below it, and past ones at the end, so a wrong date can still be fixed. */
export function ExamsScreen() {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const withCourse = (exam: Exam) => {
    const course = courseById.get(exam.courseId)
    return course ? [{ exam, course }] : []
  }
  const [next, ...later] = upcomingExams(data.exams, now).flatMap(withCourse)
  const past = pastExams(data.exams, now).flatMap(withCourse)
  /** The open form: none, a new exam (no `exam`), or the exam being edited. */
  const [editing, setEditing] = useState<{ exam?: Exam } | null>(null)

  const list = (title: string, items: typeof past, firstIndex: number) =>
    items.length > 0 && (
      <>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <ul className={styles.list} aria-label={title}>
          {items.map(({ exam, course }, index) => (
            <CalmRow
              key={exam.id}
              color={course.color}
              title={course.name}
              details={
                <>
                  {formatDateHeading(parseLocalDate(exam.date))}
                  <ExamDetails exam={exam} />
                </>
              }
              end={formatDaysLeft(examDaysLeft(exam, now))}
              action="עריכת המבחן"
              onPress={() => setEditing({ exam })}
              revealIndex={firstIndex + index}
            />
          ))}
        </ul>
      </>
    )

  return (
    <CalmPage>
      <h1 className={styles.heading}>מבחנים</h1>
      <AddButton label="הוספת מבחן" onClick={() => setEditing({})} />
      {next ? (
        <NextExam key={next.exam.id} {...next} now={now} onPress={() => setEditing({ exam: next.exam })} />
      ) : (
        <p className={styles.empty}>אין מבחנים קרובים</p>
      )}
      {list('אחר כך', later, 5)}
      {list('מבחנים שעברו', past, 5 + later.length)}
      <SampleBadge />
      {editing && <ExamDialog exam={editing.exam} onClose={() => setEditing(null)} />}
    </CalmPage>
  )
}
