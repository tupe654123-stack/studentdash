import { useState } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { dueDate } from '../../domain/assignments'
import { examDaysLeft } from '../../domain/exams'
import { nextClass } from '../../domain/schedule'
import { calendarDaysBetween } from '../../domain/time'
import type { AppData, Course } from '../../domain/types'
import { nearestUpcoming } from '../../domain/upcoming'
import { useNow } from '../../hooks/useNow'
import { CourseCard } from '../../ui/CourseCard/CourseCard'
import { formatDaysLeft, weekdayShort } from '../../ui/format'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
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
  }
  const next = nextClass(timetable, now)
  if (!next) return 'אין מפגשים קרובים'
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

/** "מבחן בעוד 84 ימים" or "מטלה בעוד 7 ימים": whichever comes first. Empty when none. */
function chipText(data: AppData, course: Course, now: Date): string {
  const nearest = nearestUpcoming(
    {
      exams: data.exams.filter((exam) => exam.courseId === course.id),
      assignments: data.assignments.filter((assignment) => assignment.courseId === course.id),
    },
    now,
  )
  if (!nearest) return ''
  if (nearest.kind === 'exam') return `מבחן ${formatDaysLeft(examDaysLeft(nearest.exam, now))}`
  return `מטלה ${formatDaysLeft(calendarDaysBetween(now, dueDate(nearest.assignment)))}`
}

/** All courses as big colored cards, with the ways to add a course and to open the weekly timetable. */
export function CoursesScreen() {
  const { data } = useAppData()
  const now = useNow()
  const [adding, setAdding] = useState(false)

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="הסמסטר הנוכחי" title="קורסים" />
      <div className={styles.bar}>
        <button type="button" className={styles.barButton} onClick={() => setAdding(true)}>
          הוספת קורס
        </button>
        <Link to="/timetable" className={styles.barButton}>
          מערכת שבועית
        </Link>
      </div>
      <div className={styles.cards}>
        {data.courses.length === 0 && <p className={styles.empty}>אין קורסים עדיין</p>}
        {data.courses.map((course, index) => (
          <Reveal key={course.id} index={2 + index}>
            <CourseCard
              course={course}
              subtitle={nextMeetingText(data, course, now)}
              chip={chipText(data, course, now)}
            />
          </Reveal>
        ))}
        <SampleBadge />
      </div>
      {adding && <CourseDialog onClose={() => setAdding(false)} />}
    </div>
  )
}
