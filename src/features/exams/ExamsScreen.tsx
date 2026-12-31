import { useState } from 'react'
import { useAppData } from '../../data/store'
import { examDaysLeft, pastExams, upcomingExams } from '../../domain/exams'
import { parseLocalDate } from '../../domain/time'
import type { Course, Exam } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { useTermView } from '../../hooks/useTermView'
import { AddButton, CalmList, CalmPage, CalmRow } from '../../ui/CalmPage/CalmPage'
import { CountUp } from '../../ui/CountUp/CountUp'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { formatDateHeading, formatDaysLeft } from '../../ui/format'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { TermSwitch } from '../../ui/TermSwitch/TermSwitch'
import { ExamDetails } from './ExamDetails'
import { ExamDialog } from './ExamDialog'
import styles from './ExamsScreen.module.css'

/** From this many days or fewer the big number turns warm. */
const URGENT_DAYS = 2

interface NextExamProps {
  exam: Exam
  course: Course
  /** Set when it is an exam of an earlier semester. */
  from?: string
  now: Date
  onPress: () => void
}

/** The nearest exam, big: how many days are left, then what and when. */
function NextExam({ exam, course, from, now, onPress }: NextExamProps) {
  const days = examDaysLeft(exam, now)
  const asNumber = days >= 2
  return (
    <button type="button" className={styles.next} onClick={onPress}>
      <Reveal as="span" index={1} className={styles.kicker}>
        {asNumber ? 'המבחן הבא, בעוד' : 'המבחן הבא'}
      </Reveal>
      <Reveal as="span" index={2} className={styles.days}>
        <span className={styles.number} data-urgent={days <= URGENT_DAYS}>
          {asNumber ? <bdi className="mono"><CountUp value={days} /></bdi> : formatDaysLeft(days)}
        </span>
        {asNumber && <span className={styles.unit}>ימים</span>}
      </Reveal>
      <Reveal as="span" index={3} className={styles.course}>
        {course.name}
      </Reveal>
      <Reveal as="span" index={4} className={styles.when}>
        {formatDateHeading(parseLocalDate(exam.date))}
        <ExamDetails exam={exam} />
        {from}
      </Reveal>
    </button>
  )
}

/** The exams of one semester: the nearest one big, the later ones below it, and past ones at the end, so a wrong date can still be fixed. */
export function ExamsScreen() {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const term = useTermView()
  const shownExams = data.exams.filter(term.showsExam)
  const withCourse = (exam: Exam) => {
    const course = courseById.get(exam.courseId)
    const own = term.termOfExam(exam)
    return course ? [{ exam, course, from: own === term.shown ? undefined : term.label(own) }] : []
  }
  const [next, ...later] = upcomingExams(shownExams, now).flatMap(withCourse)
  const past = pastExams(shownExams, now).flatMap(withCourse)
  /** The open form: none, a new exam (no `exam`), or the exam being edited. */
  const [editing, setEditing] = useState<{ exam?: Exam } | null>(null)

  const list = (title: string, items: typeof past, firstIndex: number) =>
    items.length > 0 && (
      <CalmList title={title}>
        {items.map(({ exam, course, from }, index) => (
          <CalmRow
            key={exam.id}
            color={course.color}
            title={course.name}
            details={
              <>
                {formatDateHeading(parseLocalDate(exam.date))}
                <ExamDetails exam={exam} />
                {from}
              </>
            }
            end={<DaysLeft days={examDaysLeft(exam, now)} />}
            action="עריכת המבחן"
            onPress={() => setEditing({ exam })}
            revealIndex={firstIndex + index}
          />
        ))}
      </CalmList>
    )

  return (
    <CalmPage>
      <h1 className={styles.heading}>מבחנים</h1>
      <AddButton label="הוספת מבחן" onClick={() => setEditing({})} />
      <TermSwitch view={term} />
      {next ? (
        <NextExam key={next.exam.id} {...next} now={now} onPress={() => setEditing({ exam: next.exam })} />
      ) : (
        <p className={styles.empty}>{past.length > 0 || term.terms.length < 2 ? 'אין מבחנים קרובים' : `אין עדיין מבחנים ב${term.label(term.shown)}`}</p>
      )}
      {list('אחר כך', later, 5)}
      {list('מבחנים שעברו', past, 5 + later.length)}
      <SampleBadge />
      {editing && <ExamDialog exam={editing.exam} courseId={term.courses[0]?.id} onClose={() => setEditing(null)} />}
    </CalmPage>
  )
}
