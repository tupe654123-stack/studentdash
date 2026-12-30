import { useEffect, useState } from 'react'
import { assignmentFilename, shareOrDownload } from '../../data/backup'
import { useAppData } from '../../data/store'
import { dueDate, isOverdue, sortAssignments, URGENT_DAYS } from '../../domain/assignments'
import { buildAssignmentIcs } from '../../domain/calendar'
import { calendarDaysBetween, parseLocalDate } from '../../domain/time'
import type { Assignment, Course, PersonalEvent } from '../../domain/types'
import { useLinger } from '../../hooks/useLinger'
import { useNow } from '../../hooks/useNow'
import { Dialog } from '../../ui/Dialog/Dialog'
import { DoneButton } from '../../ui/DoneButton/DoneButton'
import { formatDateHeading, formatDaysLeft } from '../../ui/format'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { AssignmentForm } from './AssignmentForm'
import { PersonalEventForm } from './PersonalEventForm'
import styles from './TasksScreen.module.css'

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

interface TasksScreenProps {
  /** How a calendar file is handed to the user (share sheet or download). Tests pass a spy. */
  download?: (filename: string, text: string) => void | Promise<void>
}

/** Soonest first: by date, then by start time (events without a time come first on their day). */
function sortEvents(events: PersonalEvent[]): PersonalEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))
}

/**
 * The open window: the "what to add" question, the actions of one assignment, or a form for an assignment/event
 * (no id = a new one).
 */
type Open = { kind: 'add' } | { kind: 'actions'; id: string } | { kind: 'assignment' | 'event'; id?: string } | null

/** How long the "the calendar app does the reminding" note stays on screen. */
const CALENDAR_NOTICE_MS = 12_000

interface TaskRowProps {
  assignment: Assignment
  course: Course
  now: Date
  index: number
  /** Just marked as submitted: it folds away in a moment. */
  leaving?: boolean
  onToggle: () => void
  onOpen: () => void
}

/** One assignment: the ring marks it as submitted, and a press anywhere else opens its actions. */
function TaskRow({ assignment, course, now, index, leaving = false, onToggle, onOpen }: TaskRowProps) {
  const due = describeDue(assignment, now)
  return (
    <Reveal as="li" index={index}>
      <div className={styles.row} data-leaving={leaving}>
        <DoneButton done={assignment.done} onToggle={onToggle} />
        <button type="button" className={styles.open} onClick={onOpen}>
          <span className={styles.text}>
            <span className={styles.title} data-done={assignment.done}>
              {assignment.title}
            </span>
            <span className={styles.sub}>{course.name}</span>
          </span>
          <span className={styles.due} data-urgent={due.urgent}>
            {due.label}
          </span>
        </button>
      </div>
    </Reveal>
  )
}

interface AssignmentActionsProps {
  assignment: Assignment
  course: Course
  now: Date
  onClose: () => void
  onEdit: () => void
  onAddToCalendar: () => void
}

/** What can be done with one assignment: open its links, add it to the calendar, edit it. */
function AssignmentActions({ assignment, course, now, onClose, onEdit, onAddToCalendar }: AssignmentActionsProps) {
  const due = describeDue(assignment, now)
  return (
    <Dialog title={assignment.title} onClose={onClose}>
      <p className={styles.details}>
        {course.name} · {due.label}
        {due.time && (
          <>
            , <bdi className="mono">{due.time}</bdi>
          </>
        )}
      </p>
      <div className={styles.actions}>
        {assignment.url && (
          <a className={styles.action} href={assignment.url} target="_blank" rel="noopener noreferrer">
            פתח את המטלה
          </a>
        )}
        {assignment.pdfUrl && (
          <a className={styles.action} href={assignment.pdfUrl} target="_blank" rel="noopener noreferrer">
            קובץ המטלה (PDF)
          </a>
        )}
        {!assignment.done && (
          <button type="button" className={styles.action} onClick={onAddToCalendar}>
            תזכורת ביומן
          </button>
        )}
        <button type="button" className={styles.action} onClick={onEdit}>
          עריכה
        </button>
      </div>
    </Dialog>
  )
}

/** Assignments by due date, submitted ones folded below them, then personal events. */
export function TasksScreen({ download = shareOrDownload }: TasksScreenProps) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const rows = sortAssignments(data.assignments).flatMap((assignment) => {
    const course = courseById.get(assignment.courseId)
    return course ? [{ assignment, course }] : []
  })
  const open = data.assignments.filter((assignment) => !assignment.done).length
  const [opened, setOpened] = useState<Open>(null)
  const [calendarNotice, setCalendarNotice] = useState(false)
  useEffect(() => {
    if (!calendarNotice) return
    const timer = setTimeout(() => setCalendarNotice(false), CALENDAR_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [calendarNotice])
  const { held, hold, release } = useLinger()
  const [showSubmitted, setShowSubmitted] = useState(false)
  // A row that was just marked keeps its place for a moment, among the open ones.
  const openRows = rows.filter(({ assignment }) => !assignment.done || held.includes(assignment.id))
  openRows.sort((a, b) => a.assignment.due.localeCompare(b.assignment.due))
  const submittedRows = rows.filter(({ assignment }) => assignment.done && !held.includes(assignment.id))
  const toggle = (assignment: Assignment): void => {
    dispatch({ type: 'toggleAssignment', id: assignment.id })
    if (assignment.done) release(assignment.id)
    else hold(assignment.id)
  }
  const events = sortEvents(data.personalEvents)
  const editedAssignment = opened?.kind === 'assignment' ? data.assignments.find((a) => a.id === opened.id) : undefined
  const chosen = opened?.kind === 'actions' ? rows.find(({ assignment }) => assignment.id === opened.id) : undefined
  const editedEvent = opened?.kind === 'event' ? data.personalEvents.find((e) => e.id === opened.id) : undefined

  return (
    <div className={styles.screen}>
      <button type="button" className={styles.add} aria-label="הוספה" onClick={() => setOpened({ kind: 'add' })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <Reveal as="h1" index={0} className={styles.heading}>
        מטלות
      </Reveal>
      <Reveal as="p" index={1} className={styles.summary}>
        {summary(data.assignments.length, open)}
      </Reveal>
      {calendarNotice && (
        <p role="status" className={styles.notice} onClick={() => setCalendarNotice(false)}>
          התזכורת נשלחת מהיומן של האייפון, לא מהאפליקציה. בחלון שנפתח לחץ על "הוספה ליומן", ומאותו רגע היומן יזכיר לך.
        </p>
      )}
      {openRows.length > 0 && (
        <ul className={styles.list} aria-label="מטלות">
          {openRows.map(({ assignment, course }, index) => (
            <TaskRow
              key={assignment.id}
              assignment={assignment}
              course={course}
              now={now}
              index={2 + index}
              leaving={assignment.done}
              onToggle={() => toggle(assignment)}
              onOpen={() => setOpened({ kind: 'actions', id: assignment.id })}
            />
          ))}
        </ul>
      )}
      {submittedRows.length > 0 && (
        <>
          <button type="button" className={styles.fold} aria-expanded={showSubmitted} onClick={() => setShowSubmitted(!showSubmitted)}>
            <span>הוגשו · {submittedRows.length}</span>
            <span>{showSubmitted ? 'הסתרה' : 'הצגה'}</span>
          </button>
          {showSubmitted && (
            <ul className={styles.submitted} aria-label="מטלות שהוגשו">
              {submittedRows.map(({ assignment, course }, index) => (
                <TaskRow
                  key={assignment.id}
                  assignment={assignment}
                  course={course}
                  now={now}
                  index={index}
                  onToggle={() => toggle(assignment)}
                  onOpen={() => setOpened({ kind: 'actions', id: assignment.id })}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {events.length > 0 && (
        <section className={styles.events} aria-labelledby="events-title">
          <h2 id="events-title" className={styles.sectionTitle}>
            אירועים אישיים
          </h2>
          <ul className={styles.eventList} aria-label="אירועים אישיים">
            {events.map((event) => (
              <li key={event.id}>
                <button type="button" className={styles.open} onClick={() => setOpened({ kind: 'event', id: event.id })}>
                  <span className={styles.text}>
                    <span className={styles.title}>{event.title}</span>
                    <span className={styles.sub}>{formatDateHeading(parseLocalDate(event.date))}</span>
                    {event.note && <span className={styles.sub}>{event.note}</span>}
                  </span>
                  <span className={styles.due}>
                    {event.start ? (
                      <bdi className="mono">
                        {event.start}
                        {event.end && `-${event.end}`}
                      </bdi>
                    ) : (
                      'כל היום'
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SampleBadge />

      {opened?.kind === 'add' && (
        <Dialog title="מה להוסיף?" onClose={() => setOpened(null)}>
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={() => setOpened({ kind: 'assignment' })}>
              מטלה
            </button>
            <button type="button" className={styles.action} onClick={() => setOpened({ kind: 'event' })}>
              אירוע אישי
            </button>
          </div>
        </Dialog>
      )}
      {chosen && (
        <AssignmentActions
          assignment={chosen.assignment}
          course={chosen.course}
          now={now}
          onClose={() => setOpened(null)}
          onEdit={() => setOpened({ kind: 'assignment', id: chosen.assignment.id })}
          onAddToCalendar={() => {
            void download(assignmentFilename(chosen.assignment.title), buildAssignmentIcs(data, chosen.assignment, now))
            setCalendarNotice(true)
            setOpened(null)
          }}
        />
      )}
      {opened?.kind === 'assignment' && (
        <AssignmentForm
          courses={data.courses}
          assignment={editedAssignment}
          onClose={() => setOpened(null)}
          onSave={(assignment) => {
            if (editedAssignment) {
              const { id: _id, ...changes } = assignment
              dispatch({ type: 'updateAssignment', id: editedAssignment.id, changes })
            } else {
              dispatch({ type: 'addAssignment', assignment })
            }
            setOpened(null)
          }}
          onDelete={
            editedAssignment
              ? () => {
                  if (!window.confirm('למחוק את המטלה? אי אפשר לשחזר אותה.')) return
                  dispatch({ type: 'deleteAssignment', id: editedAssignment.id })
                  setOpened(null)
                }
              : undefined
          }
        />
      )}
      {opened?.kind === 'event' && (
        <PersonalEventForm
          event={editedEvent}
          onClose={() => setOpened(null)}
          onSave={(event) => {
            if (editedEvent) {
              const { id: _id, ...changes } = event
              // Fields the user cleared must really disappear, so every optional field is sent (undefined removes it).
              dispatch({ type: 'updatePersonalEvent', id: editedEvent.id, changes: { start: undefined, end: undefined, note: undefined, ...changes } })
            } else {
              dispatch({ type: 'addPersonalEvent', event })
            }
            setOpened(null)
          }}
          onDelete={
            editedEvent
              ? () => {
                  if (!window.confirm('למחוק את האירוע? אי אפשר לשחזר אותו.')) return
                  dispatch({ type: 'deletePersonalEvent', id: editedEvent.id })
                  setOpened(null)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
