import { useEffect, useState } from 'react'
import { assignmentFilename, shareOrDownload } from '../../data/backup'
import { useAppData } from '../../data/store'
import { dueDate, isOverdue, sortAssignments } from '../../domain/assignments'
import { buildAssignmentIcs } from '../../domain/calendar'
import { calendarDaysBetween, parseLocalDate } from '../../domain/time'
import type { Assignment, PersonalEvent } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { formatDateHeading, formatDaysLeft } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import { AssignmentForm } from './AssignmentForm'
import { PersonalEventForm } from './PersonalEventForm'
import styles from './TasksScreen.module.css'

/** From this many days or fewer, an open assignment is shown as urgent. */
const URGENT_DAYS = 1

function summary(total: number, open: number): string {
  if (total === 0) return 'אין מטלות'
  if (open === 0) return 'הכול הוגש'
  return open === 1 ? 'מטלה אחת פתוחה' : `${open} מטלות פתוחות`
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

/** What to show under the title: "הוגש", "באיחור" or "מחר, 23:59". */
function describeDue(assignment: Assignment, now: Date): { label: string; time?: string; urgent: boolean } {
  if (assignment.done) return { label: 'הוגש', urgent: false }
  if (isOverdue(assignment, now)) return { label: 'באיחור', urgent: true }
  const due = dueDate(assignment)
  const days = calendarDaysBetween(now, due)
  return {
    label: formatDaysLeft(days),
    time: `${twoDigits(due.getHours())}:${twoDigits(due.getMinutes())}`,
    urgent: days <= URGENT_DAYS,
  }
}

/** A small bell: the "add to calendar with a reminder" button of a task. */
function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  )
}

interface TasksScreenProps {
  /** How a calendar file is handed to the user (share sheet or download). Tests pass a spy. */
  download?: (filename: string, text: string) => void | Promise<void>
}

/** A small pencil: the "edit" button of a row. */
function PencilIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

/** Soonest first: by date, then by start time (events without a time come first on their day). */
function sortEvents(events: PersonalEvent[]): PersonalEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))
}

/** What is being edited in the open form: nothing, or an assignment/event (no id = a new one). */
type Editing = { kind: 'assignment' | 'event'; id?: string } | null

/** How long the "the calendar app does the reminding" note stays on screen. */
const CALENDAR_NOTICE_MS = 12_000

/** Assignments by due date. Press the box to mark one as submitted; add, edit and delete assignments and personal events. */
export function TasksScreen({ download = shareOrDownload }: TasksScreenProps) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const rows = sortAssignments(data.assignments).flatMap((assignment) => {
    const course = courseById.get(assignment.courseId)
    return course ? [{ assignment, course }] : []
  })
  const open = data.assignments.filter((assignment) => !assignment.done).length
  const [editing, setEditing] = useState<Editing>(null)
  const [calendarNotice, setCalendarNotice] = useState(false)
  useEffect(() => {
    if (!calendarNotice) return
    const timer = setTimeout(() => setCalendarNotice(false), CALENDAR_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [calendarNotice])
  const events = sortEvents(data.personalEvents)
  const editedAssignment = editing?.kind === 'assignment' ? data.assignments.find((a) => a.id === editing.id) : undefined
  const editedEvent = editing?.kind === 'event' ? data.personalEvents.find((e) => e.id === editing.id) : undefined

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="להגשה" title="מטלות" subtitle={summary(data.assignments.length, open)} />
      {/* The add buttons live OUTSIDE the glass card, between the title and the card. */}
      <div className={styles.addBar}>
        <button type="button" className={styles.add} onClick={() => setEditing({ kind: 'assignment' })}>
          הוספת מטלה
        </button>
        <button type="button" className={styles.add} onClick={() => setEditing({ kind: 'event' })}>
          הוספת אירוע
        </button>
      </div>
      {calendarNotice && (
        <p role="status" className={styles.notice} onClick={() => setCalendarNotice(false)}>
          התזכורת נשלחת מהיומן של האייפון, לא מהאפליקציה. בחלון שנפתח לחץ על "הוספה ליומן", ומאותו רגע היומן יזכיר לך.
        </p>
      )}
      <Sheet top={300} revealIndex={3}>
        {rows.length > 0 ? (
          <ul className={styles.list} aria-label="מטלות">
            {rows.map(({ assignment, course }, index) => {
              const due = describeDue(assignment, now)
              return (
                <ListRow key={assignment.id} color={course.color} revealIndex={4 + index}>
                  <button
                    type="button"
                    className={styles.check}
                    aria-label={assignment.done ? 'סמן כלא הוגש' : 'סמן כהוגש'}
                    onClick={() => dispatch({ type: 'toggleAssignment', id: assignment.id })}
                  >
                    <span className={styles.box} data-done={assignment.done} />
                  </button>
                  <div className={styles.text}>
                    <span className={styles.titleLine}>
                      <span className={`${styles.code} mono`}>{course.code}</span>
                      <span className={styles.title} data-done={assignment.done}>
                        {assignment.title}
                      </span>
                    </span>
                    <span className={styles.due} data-urgent={due.urgent}>
                      {due.label}
                      {due.time && (
                        <>
                          , <bdi className="mono">{due.time}</bdi>
                        </>
                      )}
                    </span>
                    {(assignment.url || assignment.pdfUrl) && (
                      <span className={styles.links}>
                        {assignment.url && (
                          <a href={assignment.url} target="_blank" rel="noopener noreferrer">
                            פתח את המטלה
                          </a>
                        )}
                        {assignment.pdfUrl && (
                          <a href={assignment.pdfUrl} target="_blank" rel="noopener noreferrer">
                            קובץ המטלה (PDF)
                          </a>
                        )}
                      </span>
                    )}
                  </div>
                  {!assignment.done && (
                    <button
                      type="button"
                      className={styles.edit}
                      aria-label={`הוספה ליומן: ${assignment.title}`}
                      onClick={() => {
                        void download(assignmentFilename(assignment.title), buildAssignmentIcs(data, assignment, now))
                        setCalendarNotice(true)
                      }}
                    >
                      <BellIcon />
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.edit}
                    aria-label={`עריכת ${assignment.title}`}
                    onClick={() => setEditing({ kind: 'assignment', id: assignment.id })}
                  >
                    <PencilIcon />
                  </button>
                </ListRow>
              )
            })}
          </ul>
        ) : (
          <p className={styles.empty}>אין מטלות</p>
        )}

        <h2 className={styles.sectionTitle}>אירועים אישיים</h2>
        {events.length > 0 ? (
          <ul className={styles.list} aria-label="אירועים אישיים">
            {events.map((event, index) => (
              <ListRow key={event.id} color="var(--p1)" revealIndex={4 + rows.length + index}>
                <div className={styles.text}>
                  <span className={styles.title}>{event.title}</span>
                  <span className={styles.due}>
                    {formatDateHeading(parseLocalDate(event.date))},{' '}
                    {event.start ? (
                      <bdi className="mono">
                        {event.start}
                        {event.end && `-${event.end}`}
                      </bdi>
                    ) : (
                      <span>כל היום</span>
                    )}
                  </span>
                  {event.note && <span className={styles.note}>{event.note}</span>}
                </div>
                <button
                  type="button"
                  className={styles.edit}
                  aria-label={`עריכת ${event.title}`}
                  onClick={() => setEditing({ kind: 'event', id: event.id })}
                >
                  <PencilIcon />
                </button>
              </ListRow>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>אין אירועים אישיים</p>
        )}
        <SampleBadge />
      </Sheet>

      {editing?.kind === 'assignment' && (
        <AssignmentForm
          courses={data.courses}
          assignment={editedAssignment}
          onClose={() => setEditing(null)}
          onSave={(assignment) => {
            if (editedAssignment) {
              const { id: _id, ...changes } = assignment
              dispatch({ type: 'updateAssignment', id: editedAssignment.id, changes })
            } else {
              dispatch({ type: 'addAssignment', assignment })
            }
            setEditing(null)
          }}
          onDelete={
            editedAssignment
              ? () => {
                  if (!window.confirm('למחוק את המטלה? אי אפשר לשחזר אותה.')) return
                  dispatch({ type: 'deleteAssignment', id: editedAssignment.id })
                  setEditing(null)
                }
              : undefined
          }
        />
      )}
      {editing?.kind === 'event' && (
        <PersonalEventForm
          event={editedEvent}
          onClose={() => setEditing(null)}
          onSave={(event) => {
            if (editedEvent) {
              const { id: _id, ...changes } = event
              // Fields the user cleared must really disappear, so every optional field is sent (undefined removes it).
              dispatch({ type: 'updatePersonalEvent', id: editedEvent.id, changes: { start: undefined, end: undefined, note: undefined, ...changes } })
            } else {
              dispatch({ type: 'addPersonalEvent', event })
            }
            setEditing(null)
          }}
          onDelete={
            editedEvent
              ? () => {
                  if (!window.confirm('למחוק את האירוע? אי אפשר לשחזר אותו.')) return
                  dispatch({ type: 'deletePersonalEvent', id: editedEvent.id })
                  setEditing(null)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
