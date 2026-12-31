import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAppData } from '../../data/store'
import { dueDate } from '../../domain/assignments'
import { examDaysLeft, pastExams, upcomingExams } from '../../domain/exams'
import { isoDate } from '../../domain/schedule'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { ClassMeeting, Exam } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { useTermView } from '../../hooks/useTermView'
import { ActionDialog } from '../../ui/ActionDialog/ActionDialog'
import { BackLink, CalmList, CalmPage, CalmRow, CalmTitle, MoreButton } from '../../ui/CalmPage/CalmPage'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { formatDateHeading, weekdayNameByIndex } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ExamDetails } from '../exams/ExamDetails'
import { ExamDialog } from '../exams/ExamDialog'
import { TaskRow } from '../tasks/TaskRow'
import { CourseDialog } from './CourseDialog'
import styles from './Courses.module.css'
import { MeetingDialog } from './MeetingDialog'
import { PlaceText } from './PlaceText'

const DATED_CLASSES_SHOWN = 5

/** What is open: nothing, the list of actions, the course's form, or the form of a class or exam (without one: a new one). */
type Opened = { kind: 'actions' | 'course' } | { kind: 'meeting'; meeting?: ClassMeeting } | { kind: 'exam'; exam?: Exam } | null

/** One course: its weekly meetings, its exams and its assignments. The course, its classes and its exams can be changed here. */
export function CourseDetailScreen() {
  const { id } = useParams()
  const { data, dispatch } = useAppData()
  const now = useNow()
  const navigate = useNavigate()
  const term = useTermView()
  const [opened, setOpened] = useState<Opened>(null)
  const course = data.courses.find((candidate) => candidate.id === id)

  if (!course) {
    return (
      <CalmPage>
        <BackLink to="/courses">חזרה לקורסים</BackLink>
        <CalmTitle>קורס לא נמצא</CalmTitle>
      </CalmPage>
    )
  }

  // Back to the semester of this course.
  const ownTerm = [term.current, ...term.terms].find((candidate) => term.coursesOf(candidate).includes(course)) ?? term.current
  const backTo = term.linkTo('/courses', ownTerm)

  const meetings = data.meetings
    .filter((meeting) => meeting.courseId === course.id)
    .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start))
  // From the college calendar: exact dates. A few are enough, the calendar holds a whole semester.
  const today = isoDate(now)
  const dated = (data.calendarClasses ?? []).filter((item) => item.courseId === course.id && item.date >= today).slice(0, DATED_CLASSES_SHOWN)
  const courseExams = data.exams.filter((exam) => exam.courseId === course.id)
  // Past exams stay listed (after the coming ones), so a date typed wrong can still be fixed.
  const exams = [...upcomingExams(courseExams, now), ...pastExams(courseExams, now)]
  // By date only: a row that was just marked as submitted stays where it is.
  const assignments = data.assignments.filter((assignment) => assignment.courseId === course.id).sort((a, b) => a.due.localeCompare(b.due))

  const isEmpty = meetings.length + dated.length + exams.length + assignments.length === 0

  return (
    <CalmPage>
      <BackLink to={backTo}>קורסים</BackLink>
      <MoreButton onClick={() => setOpened({ kind: 'actions' })} />
      <CalmTitle summary={course.code}>{course.name}</CalmTitle>
      {isEmpty && <p className={styles.empty}>אין עדיין שיעורים, מבחנים או מטלות. מוסיפים אותם משלוש הנקודות למעלה.</p>}
      {meetings.length > 0 && (
        <CalmList title="מפגשים">
          {meetings.map((meeting, index) => (
            <CalmRow
              key={meetingKey(meeting)}
              color={course.color}
              title={weekdayNameByIndex(meeting.weekday)}
              details={(meeting.room || meeting.building) && <PlaceText room={meeting.room} building={meeting.building} />}
              end={
                <bdi>
                  {meeting.start}–{meeting.end}
                </bdi>
              }
              action="עריכת השיעור"
              onPress={() => setOpened({ kind: 'meeting', meeting })}
              revealIndex={2 + index}
            />
          ))}
        </CalmList>
      )}
      {dated.length > 0 && (
        <CalmList title="השיעורים הקרובים לפי יומן המכללה">
          {dated.map((item, index) => (
            <CalmRow
              key={`${item.date}-${item.start}`}
              color={course.color}
              title={formatDateHeading(parseLocalDate(item.date))}
              details={item.room && <bdi>{item.room}</bdi>}
              end={
                <bdi>
                  {item.start}–{item.end}
                </bdi>
              }
              revealIndex={2 + meetings.length + index}
            />
          ))}
        </CalmList>
      )}
      {exams.length > 0 && (
        <CalmList title="מבחנים">
          {exams.map((exam, index) => (
            <CalmRow
              key={exam.id}
              color={course.color}
              title={formatDateHeading(parseLocalDate(exam.date))}
              details={<ExamDetails exam={exam} />}
              end={<DaysLeft days={examDaysLeft(exam, now)} />}
              action="עריכת המבחן"
              onPress={() => setOpened({ kind: 'exam', exam })}
              revealIndex={3 + meetings.length + index}
            />
          ))}
        </CalmList>
      )}
      {assignments.length > 0 && (
        <CalmList title="מטלות" line>
          {assignments.map((assignment, index) => (
            <TaskRow
              key={assignment.id}
              assignment={assignment}
              sub={formatDateHeading(dueDate(assignment))}
              now={now}
              index={4 + meetings.length + exams.length + index}
              onToggle={() => dispatch({ type: 'toggleAssignment', id: assignment.id })}
              onOpen={() => void navigate('/tasks')}
            />
          ))}
        </CalmList>
      )}
      <SampleBadge />
      {opened?.kind === 'actions' && (
        <ActionDialog
          title={course.name}
          actions={[
            { label: 'הוספת שיעור', onPress: () => setOpened({ kind: 'meeting' }) },
            { label: 'הוספת מבחן', onPress: () => setOpened({ kind: 'exam' }) },
            { label: 'עריכת הקורס', onPress: () => setOpened({ kind: 'course' }) },
          ]}
          onClose={() => setOpened(null)}
        />
      )}
      {opened?.kind === 'course' && (
        <CourseDialog course={course} onClose={() => setOpened(null)} onDeleted={() => void navigate(backTo, { replace: true })} />
      )}
      {opened?.kind === 'meeting' && <MeetingDialog meeting={opened.meeting} courseId={course.id} onClose={() => setOpened(null)} />}
      {opened?.kind === 'exam' && <ExamDialog exam={opened.exam} courseId={course.id} onClose={() => setOpened(null)} />}
    </CalmPage>
  )
}
