import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAppData } from '../../data/store'
import { dueDate, sortAssignments } from '../../domain/assignments'
import { examDaysLeft, pastExams, upcomingExams } from '../../domain/exams'
import { isoDate } from '../../domain/schedule'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { ClassMeeting, Exam } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { EditButton } from '../../ui/EditButton/EditButton'
import { formatDateHeading, formatDaysLeft, weekdayNameByIndex } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import { ExamDialog } from '../exams/ExamDialog'
import { CourseDialog } from './CourseDialog'
import styles from './Courses.module.css'
import { MeetingDialog } from './MeetingDialog'

function Section({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children.length > 0 ? (
        <ul className={styles.list} aria-label={title}>
          {children}
        </ul>
      ) : (
        <p className={styles.empty}>{empty}</p>
      )}
    </>
  )
}

const DATED_CLASSES_SHOWN = 5

/** Which form is open: none, the course itself, or a class or exam (without one: a new one). */
type Editing = { kind: 'course' } | { kind: 'meeting'; meeting?: ClassMeeting } | { kind: 'exam'; exam?: Exam } | null

/** One course: its weekly meetings, its exams and its assignments. The course, its classes and its exams can be changed here. */
export function CourseDetailScreen() {
  const { id } = useParams()
  const { data } = useAppData()
  const now = useNow()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Editing>(null)
  const course = data.courses.find((candidate) => candidate.id === id)

  if (!course) {
    return (
      <div className={styles.screen}>
        <Link to="/courses" className={styles.back}>
          ‹ חזרה לקורסים
        </Link>
        <ScreenHeader kicker="אופס" title="קורס לא נמצא" />
      </div>
    )
  }

  const meetings = data.meetings
    .filter((meeting) => meeting.courseId === course.id)
    .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start))
  // From the college calendar: exact dates. A few are enough, the calendar holds a whole semester.
  const today = isoDate(now)
  const dated = (data.calendarClasses ?? []).filter((item) => item.courseId === course.id && item.date >= today).slice(0, DATED_CLASSES_SHOWN)
  const courseExams = data.exams.filter((exam) => exam.courseId === course.id)
  // Past exams stay listed (after the coming ones), so a date typed wrong can still be fixed.
  const exams = [...upcomingExams(courseExams, now), ...pastExams(courseExams, now)]
  const assignments = sortAssignments(data.assignments.filter((assignment) => assignment.courseId === course.id))

  return (
    <div className={styles.screen}>
      <Link to="/courses" className={styles.back}>
        ‹ קורסים
      </Link>
      <ScreenHeader kicker={course.code} title={course.name} />
      <div className={`${styles.bar} ${styles.barLow}`}>
        <button type="button" className={styles.barButton} onClick={() => setEditing({ kind: 'meeting' })}>
          הוספת שיעור
        </button>
        <button type="button" className={styles.barButton} onClick={() => setEditing({ kind: 'exam' })}>
          הוספת מבחן
        </button>
        <button type="button" className={styles.barButton} onClick={() => setEditing({ kind: 'course' })}>
          עריכה
        </button>
      </div>
      <Sheet top={300} revealIndex={2}>
        <Section title="מפגשים" empty={dated.length > 0 ? 'לא הוגדר שיעור שבועי קבוע' : 'אין מפגשים'}>
          {meetings.map((meeting, index) => (
            <ListRow key={meetingKey(meeting)} color={course.color} revealIndex={3 + index}>
              <div className={styles.rowText}>
                <span className={styles.rowName}>
                  {weekdayNameByIndex(meeting.weekday)}{' '}
                  <bdi className="mono">
                    {meeting.start}–{meeting.end}
                  </bdi>
                </span>
                {(meeting.room || meeting.building) && (
                  <span className={styles.rowSub}>
                    {meeting.room && (
                      <>
                        כיתה <bdi>{meeting.room}</bdi>
                      </>
                    )}
                    {meeting.room && meeting.building && ' · '}
                    {meeting.building && (
                      <>
                        בניין <bdi>{meeting.building}</bdi>
                      </>
                    )}
                  </span>
                )}
              </div>
              <EditButton label={`עריכת השיעור ב${weekdayNameByIndex(meeting.weekday)} ${meeting.start}`} onClick={() => setEditing({ kind: 'meeting', meeting })} />
            </ListRow>
          ))}
        </Section>
        {dated.length > 0 && (
          <Section title="השיעורים הקרובים לפי יומן המכללה" empty="">
            {dated.map((item, index) => (
              <ListRow key={`${item.date}-${item.start}`} color={course.color} revealIndex={3 + meetings.length + index}>
                <div className={styles.rowText}>
                  <span className={styles.rowName}>{formatDateHeading(parseLocalDate(item.date))}</span>
                  <span className={styles.rowSub}>
                    <bdi>
                      {item.start}–{item.end}
                    </bdi>
                    {item.room && (
                      <>
                        {' · '}
                        <bdi>{item.room}</bdi>
                      </>
                    )}
                  </span>
                </div>
              </ListRow>
            ))}
          </Section>
        )}
        <Section title="מבחנים" empty="אין מבחנים">
          {exams.map((exam, index) => (
            <ListRow key={exam.id} color={course.color} revealIndex={3 + meetings.length + index}>
              <div className={styles.rowText}>
                <span className={styles.rowName}>{formatDateHeading(parseLocalDate(exam.date))}</span>
                <span className={styles.rowSub}>
                  {exam.start && <bdi>{exam.start}</bdi>}
                  {exam.start && exam.room && ' · '}
                  {exam.room && (
                    <>
                      כיתה <bdi>{exam.room}</bdi>
                    </>
                  )}
                </span>
              </div>
              <span className={styles.days}>{formatDaysLeft(examDaysLeft(exam, now))}</span>
              <EditButton label={`עריכת המבחן ב${formatDateHeading(parseLocalDate(exam.date))}`} onClick={() => setEditing({ kind: 'exam', exam })} />
            </ListRow>
          ))}
        </Section>
        <Section title="מטלות" empty="אין מטלות">
          {assignments.map((assignment, index) => (
            <ListRow key={assignment.id} color={course.color} revealIndex={3 + meetings.length + exams.length + index}>
              <div className={styles.rowText}>
                <span className={styles.rowName}>{assignment.title}</span>
                <span className={styles.rowSub}>
                  {assignment.done ? 'הוגש' : formatDateHeading(dueDate(assignment))}
                </span>
              </div>
            </ListRow>
          ))}
        </Section>
        <SampleBadge />
      </Sheet>
      {editing?.kind === 'course' && (
        <CourseDialog course={course} onClose={() => setEditing(null)} onDeleted={() => void navigate('/courses', { replace: true })} />
      )}
      {editing?.kind === 'meeting' && <MeetingDialog meeting={editing.meeting} courseId={course.id} onClose={() => setEditing(null)} />}
      {editing?.kind === 'exam' && <ExamDialog exam={editing.exam} courseId={course.id} onClose={() => setEditing(null)} />}
    </div>
  )
}
