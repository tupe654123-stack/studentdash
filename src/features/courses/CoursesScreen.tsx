import { useState, type ReactNode } from 'react'
import { useAppData } from '../../data/store'
import { dueDate } from '../../domain/assignments'
import { examDaysLeft } from '../../domain/exams'
import { nextClass } from '../../domain/schedule'
import { calendarDaysBetween } from '../../domain/time'
import type { AppData, Course } from '../../domain/types'
import { nearestUpcoming } from '../../domain/upcoming'
import { useNow } from '../../hooks/useNow'
import { useTermView } from '../../hooks/useTermView'
import { AddButton, CalmPage, CalmRow, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { formatDateHeading, weekdayShort } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { TermSwitch } from '../../ui/TermSwitch/TermSwitch'
import { CourseDialog } from './CourseDialog'
import styles from './Courses.module.css'

/** "שני 09:00, כיתה 204, בניין B" for the course's next meeting. */
function nextMeetingText(data: AppData, course: Course, now: Date) {
  const timetable = {
    semester: data.semester,
    meetings: data.meetings.filter((m) => m.courseId === course.id),
    exceptions: data.exceptions.filter((e) => e.courseId === course.id),
    extraClasses: data.extraClasses.filter((e) => e.courseId === course.id),
    breaks: data.breaks,
    calendarClasses: data.calendarClasses?.filter((item) => item.courseId === course.id),
    courses: [course],
  }
  const next = nextClass(timetable, now)
  if (!next) return 'אין מפגשים קרובים'
  // Weeks away (the other semester, or after a break): the date matters, and the room may still change.
  if (calendarDaysBetween(now, next.startsAt) >= 7) {
    return (
      <>
        {formatDateHeading(next.startsAt)}, <bdi>{next.meeting.start}</bdi>
      </>
    )
  }
  return (
    <>
      {weekdayShort(next.startsAt)} <bdi>{next.meeting.start}</bdi>
      {next.meeting.room && (
        <>
          , כיתה <bdi>{next.meeting.room}</bdi>
        </>
      )}
      {next.meeting.building && (
        <>
          , בניין <bdi>{next.meeting.building}</bdi>
        </>
      )}
    </>
  )
}

/** "מבחן בעוד 84 ימים" or "מטלה בעוד 7 ימים": whichever comes first. Nothing when none. */
function nearestText(data: AppData, course: Course, now: Date): ReactNode {
  const nearest = nearestUpcoming(
    {
      exams: data.exams.filter((exam) => exam.courseId === course.id),
      assignments: data.assignments.filter((assignment) => assignment.courseId === course.id),
    },
    now,
  )
  if (!nearest) return undefined
  if (nearest.kind === 'exam') return <>מבחן <DaysLeft days={examDaysLeft(nearest.exam, now)} /></>
  return <>מטלה <DaysLeft days={calendarDaysBetween(now, dueDate(nearest.assignment))} /></>
}

/** The courses of one semester, each with its next meeting. The weekly timetable is one press away, under the line. */
export function CoursesScreen() {
  const { data } = useAppData()
  const now = useNow()
  const term = useTermView()
  const [adding, setAdding] = useState(false)

  return (
    <CalmPage>
      <AddButton label="הוספת קורס" onClick={() => setAdding(true)} />
      <CalmTitle>קורסים</CalmTitle>
      <TermSwitch view={term} />
      {term.courses.length === 0 && <p className={styles.empty}>אין קורסים עדיין</p>}
      <ul key={term.shown} className={styles.courses} aria-label="קורסים">
        {term.courses.map((course, index) => (
          <CalmRow
            key={course.id}
            color={course.color}
            title={course.name}
            details={nextMeetingText(data, course, now)}
            end={nearestText(data, course, now)}
            to={`/courses/${course.id}`}
            revealIndex={1 + index}
          />
        ))}
      </ul>
      <ul className={styles.links}>
        <CalmRow title="מערכת שבועית" arrow to={term.linkTo('/timetable')} revealIndex={2 + term.courses.length} />
      </ul>
      <SampleBadge />
      {adding && <CourseDialog onClose={() => setAdding(false)} />}
    </CalmPage>
  )
}
