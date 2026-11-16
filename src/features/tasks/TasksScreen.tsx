import { useAppData } from '../../data/store'
import { dueDate, isOverdue, sortAssignments } from '../../domain/assignments'
import { calendarDaysBetween } from '../../domain/time'
import type { Assignment } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { formatDaysLeft } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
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

/** Assignments by due date. Press the box to mark one as submitted. */
export function TasksScreen() {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const rows = sortAssignments(data.assignments).flatMap((assignment) => {
    const course = courseById.get(assignment.courseId)
    return course ? [{ assignment, course }] : []
  })
  const open = data.assignments.filter((assignment) => !assignment.done).length

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="להגשה" title="מטלות" subtitle={summary(data.assignments.length, open)} />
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
                </ListRow>
              )
            })}
          </ul>
        ) : (
          <p className={styles.empty}>אין מטלות</p>
        )}
        <SampleBadge />
      </Sheet>
    </div>
  )
}
