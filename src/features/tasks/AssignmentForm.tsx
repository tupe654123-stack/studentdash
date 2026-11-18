import { useId, useState, type FormEvent } from 'react'
import { isWebLink } from '../../domain/links'
import type { Assignment, Course } from '../../domain/types'
import { Dialog } from '../../ui/Dialog/Dialog'
import styles from './FormFields.module.css'
import { newId } from './newId'

/** The time an assignment is due when the user does not pick one. */
const DEFAULT_TIME = '23:59'

/** Reminder choices: minutes before the due time (0 = no reminder). One day before is the default. */
const REMINDERS: ReadonlyArray<readonly [number, string]> = [
  [0, 'ללא תזכורת'],
  [60, 'שעה לפני'],
  [180, '3 שעות לפני'],
  [1440, 'יום לפני'],
  [2880, 'יומיים לפני'],
  [10080, 'שבוע לפני'],
]
const DEFAULT_REMINDER = 1440

interface AssignmentFormProps {
  courses: Course[]
  /** Present when editing; absent when adding. */
  assignment?: Assignment
  onSave: (assignment: Assignment) => void
  onDelete?: () => void
  onClose: () => void
}

/** The pieces of an assignment as typed in the form, and what is wrong with them (empty = fine). */
function check(values: { title: string; courseId: string; date: string; url: string }): string[] {
  const problems: string[] = []
  if (values.title.trim() === '') problems.push('נא להזין שם למטלה')
  if (values.courseId === '') problems.push('נא לבחור קורס')
  if (values.date === '') problems.push('נא להזין תאריך הגשה')
  if (values.url.trim() !== '' && !isWebLink(values.url.trim())) problems.push('קישור חייב להתחיל ב-http או https ולא לכלול רווחים')
  return problems
}

/** Add or edit one assignment: title, course, due date and time, and an optional link. */
export function AssignmentForm({ courses, assignment, onSave, onDelete, onClose }: AssignmentFormProps) {
  const ids = { title: useId(), course: useId(), date: useId(), time: useId(), url: useId(), remind: useId() }
  const [title, setTitle] = useState(assignment?.title ?? '')
  const [courseId, setCourseId] = useState(assignment?.courseId ?? courses[0]?.id ?? '')
  const [date, setDate] = useState(assignment?.due.slice(0, 10) ?? '')
  const [time, setTime] = useState(assignment?.due.slice(11, 16) || DEFAULT_TIME)
  const [url, setUrl] = useState(assignment?.url ?? '')
  const [remind, setRemind] = useState(String(assignment?.remindMinutes ?? DEFAULT_REMINDER))
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const found = check({ title, courseId, date, url })
    setProblems(found)
    if (found.length > 0) return
    const link = url.trim()
    onSave({
      ...(assignment ?? { id: newId('a'), done: false, source: 'manual' as const }),
      title: title.trim(),
      courseId,
      due: `${date}T${time || DEFAULT_TIME}:00`,
      remindMinutes: Number(remind),
      ...(link !== '' && { url: link }),
      ...(link === '' && assignment && { url: undefined }),
    })
  }

  return (
    <Dialog title={assignment ? 'עריכת מטלה' : 'מטלה חדשה'} onClose={onClose}>
      {courses.length === 0 ? (
        <>
          <p className={styles.notice}>אין קורסים עדיין. טען קורסים בהגדרות (ייבוא נתונים) לפני שמוסיפים מטלה.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={onClose}>
              סגור
            </button>
          </div>
        </>
      ) : (
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={styles.field}>
            <label htmlFor={ids.title} className={styles.label}>
              שם המטלה
            </label>
            <input id={ids.title} className={styles.input} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
          </div>
          <div className={styles.field}>
            <label htmlFor={ids.course} className={styles.label}>
              קורס
            </label>
            <select id={ids.course} className={styles.input} value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label htmlFor={ids.date} className={styles.label}>
                תאריך הגשה
              </label>
              <input id={ids.date} type="date" className={styles.input} value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className={styles.field}>
              <label htmlFor={ids.time} className={styles.label}>
                שעת הגשה
              </label>
              <input id={ids.time} type="time" className={styles.input} value={time} onChange={(event) => setTime(event.target.value)} />
            </div>
          </div>
          <div className={styles.field}>
            <label htmlFor={ids.remind} className={styles.label}>
              תזכורת
            </label>
            <select id={ids.remind} className={styles.input} value={remind} onChange={(event) => setRemind(event.target.value)}>
              {REMINDERS.map(([minutes, label]) => (
                <option key={minutes} value={minutes}>
                  {label}
                </option>
              ))}
              {!REMINDERS.some(([minutes]) => String(minutes) === remind) && <option value={remind}>{remind} דקות לפני</option>}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor={ids.url} className={styles.label}>
              קישור (לא חובה)
            </label>
            <input id={ids.url} type="url" dir="ltr" className={styles.input} value={url} onChange={(event) => setUrl(event.target.value)} maxLength={2000} />
          </div>
          {problems.length > 0 && (
            <ul role="alert" className={styles.error}>
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            <button type="submit" className={styles.primary}>
              שמור
            </button>
            <button type="button" className={styles.secondary} onClick={onClose}>
              ביטול
            </button>
            {onDelete && (
              <button type="button" className={styles.danger} onClick={onDelete}>
                מחק
              </button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  )
}
