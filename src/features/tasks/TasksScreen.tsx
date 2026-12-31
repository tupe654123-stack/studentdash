import { Fragment, useEffect, useState } from 'react'
import { assignmentFilename, shareOrDownload } from '../../data/backup'
import { useAppData } from '../../data/store'
import { dueDate, sortAssignments } from '../../domain/assignments'
import { buildAssignmentIcs } from '../../domain/calendar'
import { parseLocalDate } from '../../domain/time'
import type { Assignment, Course, PersonalEvent } from '../../domain/types'
import { useLinger } from '../../hooks/useLinger'
import { useNow } from '../../hooks/useNow'
import { useTermView } from '../../hooks/useTermView'
import { ActionDialog } from '../../ui/ActionDialog/ActionDialog'
import { AddButton, CalmPage, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { formatDateHeading } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { UndoNotice } from '../../ui/UndoNotice/UndoNotice'
import { useUndo } from '../../ui/UndoNotice/useUndo'
import { AssignmentForm } from './AssignmentForm'
import { PersonalEventForm } from './PersonalEventForm'
import { describeDue } from './describeDue'
import { TaskRow } from './TaskRow'
import row from './TaskRow.module.css'
import styles from './TasksScreen.module.css'

const dayAndMonth = (date: Date): string => `${date.getDate()}.${date.getMonth() + 1}`

function summary(total: number, open: number): string {
  if (total === 0) return 'אין מטלות'
  if (open === 0) return 'הכול הוגש'
  return open === 1 ? 'מטלה אחת פתוחה' : `${open} מטלות פתוחות`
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
    <ActionDialog
      title={assignment.title}
      details={
        <>
          {course.name} · {due.label}
          {due.time && (
            <>
              , <bdi className="mono">{due.time}</bdi>
            </>
          )}
        </>
      }
      actions={[
        ...(assignment.url ? [{ label: 'פתח את המטלה', href: assignment.url }] : []),
        ...(assignment.pdfUrl ? [{ label: 'קובץ המטלה (PDF)', href: assignment.pdfUrl }] : []),
        ...(assignment.done ? [] : [{ label: 'תזכורת ביומן', onPress: onAddToCalendar }]),
        { label: 'עריכה', onPress: onEdit },
      ]}
      onClose={onClose}
    />
  )
}

/** Assignments by due date, submitted ones folded below them, then personal events. */
export function TasksScreen({ download = shareOrDownload }: TasksScreenProps) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const { current, label, courses, termOfAssignment } = useTermView()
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
  const { held, hold, release, folding, locked } = useLinger()
  const { marked, offer, clear } = useUndo()
  const [showSubmitted, setShowSubmitted] = useState(false)
  // A row that was just marked keeps its place for a moment, among the open ones.
  const openRows = rows.filter(({ assignment }) => !assignment.done || held.includes(assignment.id))
  openRows.sort((a, b) => a.assignment.due.localeCompare(b.assignment.due))
  // Open assignments of this semester and of earlier ones come first; those of a later semester follow under its name.
  const isLater = ({ assignment }: (typeof rows)[number]) => termOfAssignment(assignment) > current
  const laterTerms = [...new Set(openRows.filter(isLater).map(({ assignment }) => termOfAssignment(assignment)))].sort()
  const openLists = [
    { title: 'מטלות', heading: false, rows: openRows.filter((item) => !isLater(item)) },
    ...laterTerms.map((term) => ({ title: label(term), heading: true, rows: openRows.filter(({ assignment }) => termOfAssignment(assignment) === term) })),
  ].filter((list) => list.rows.length > 0)
  const submittedRows = rows.filter(({ assignment }) => assignment.done && !held.includes(assignment.id))
  const stillAhead = submittedRows.filter(({ assignment }) => dueDate(assignment) > now).length
  const toggle = (assignment: Assignment): void => {
    if (locked) return
    dispatch({ type: 'toggleAssignment', id: assignment.id })
    if (assignment.done) {
      release(assignment.id)
      if (marked?.id === assignment.id) clear()
    } else {
      hold(assignment.id)
      offer(assignment)
    }
  }
  const events = sortEvents(data.personalEvents)
  const editedAssignment = opened?.kind === 'assignment' ? data.assignments.find((a) => a.id === opened.id) : undefined
  const chosen = opened?.kind === 'actions' ? rows.find(({ assignment }) => assignment.id === opened.id) : undefined
  const editedEvent = opened?.kind === 'event' ? data.personalEvents.find((e) => e.id === opened.id) : undefined

  return (
    <CalmPage>
      <AddButton label="הוספה" onClick={() => setOpened({ kind: 'add' })} />
      <CalmTitle summary={summary(data.assignments.length, open)}>מטלות</CalmTitle>
      {calendarNotice && (
        <p role="status" className={styles.notice} onClick={() => setCalendarNotice(false)}>
          התזכורת נשלחת מהיומן של האייפון, לא מהאפליקציה. בחלון שנפתח לחץ על "הוספה ליומן", ומאותו רגע היומן יזכיר לך.
        </p>
      )}
      {openLists.map((list) => (
        <Fragment key={list.title}>
          {list.heading && <h2 className={styles.laterTitle}>{list.title}</h2>}
          <ul className={styles.list} aria-label={list.title}>
            {list.rows.map(({ assignment, course }, index) => (
              <TaskRow
                key={assignment.id}
                assignment={assignment}
                sub={course.name}
                now={now}
                index={2 + index}
                leaving={folding && assignment.done}
                onToggle={() => toggle(assignment)}
                onOpen={() => setOpened({ kind: 'actions', id: assignment.id })}
              />
            ))}
          </ul>
        </Fragment>
      ))}
      {submittedRows.length > 0 && (
        <>
          <button type="button" className={styles.fold} aria-expanded={showSubmitted} onClick={() => setShowSubmitted(!showSubmitted)}>
            <span>
              הוגשו · {submittedRows.length}
              {stillAhead > 0 && ` · ${stillAhead} שמועדן עוד לא עבר`}
            </span>
            <span>{showSubmitted ? 'הסתרה' : 'הצגה'}</span>
          </button>
          {showSubmitted && (
            <ul className={styles.submitted} aria-label="מטלות שהוגשו">
              {submittedRows.map(({ assignment, course }, index) => (
                <TaskRow
                  key={assignment.id}
                  assignment={assignment}
                  sub={`${course.name} · להגשה עד ${dayAndMonth(dueDate(assignment))}`}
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
                <button type="button" className={row.open} onClick={() => setOpened({ kind: 'event', id: event.id })}>
                  <span className={row.text}>
                    <span className={row.title}>{event.title}</span>
                    <span className={row.sub}>{formatDateHeading(parseLocalDate(event.date))}</span>
                    {event.note && <span className={row.sub}>{event.note}</span>}
                  </span>
                  <span className={row.due}>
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
      {marked && (
        <UndoNotice
          title={marked.title}
          onUndo={() => {
            dispatch({ type: 'toggleAssignment', id: marked.id })
            release(marked.id)
            clear()
          }}
        />
      )}

      {opened?.kind === 'add' && (
        <ActionDialog
          title="מה להוסיף?"
          actions={[
            { label: 'מטלה', onPress: () => setOpened({ kind: 'assignment' }) },
            { label: 'אירוע אישי', onPress: () => setOpened({ kind: 'event' }) },
          ]}
          onClose={() => setOpened(null)}
        />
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
          courses={[...courses, ...data.courses.filter((course) => !courses.includes(course))]}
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
    </CalmPage>
  )
}
