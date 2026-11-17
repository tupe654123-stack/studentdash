import { useId, useState, type FormEvent } from 'react'
import type { PersonalEvent } from '../../domain/types'
import { Dialog } from '../../ui/Dialog/Dialog'
import styles from './FormFields.module.css'
import { newId } from './newId'

interface PersonalEventFormProps {
  /** Present when editing; absent when adding. */
  event?: PersonalEvent
  onSave: (event: PersonalEvent) => void
  onDelete?: () => void
  onClose: () => void
}

function check(values: { title: string; date: string; start: string; end: string }): string[] {
  const problems: string[] = []
  if (values.title.trim() === '') problems.push('נא להזין שם לאירוע')
  if (values.date === '') problems.push('נא להזין תאריך')
  if (values.end !== '' && values.start === '') problems.push('שעת סיום דורשת שעת התחלה')
  if (values.start !== '' && values.end !== '' && values.end < values.start) problems.push('שעת הסיום קודמת לשעת ההתחלה')
  return problems
}

/** Add or edit a personal event: a title, a date, optional times (no times = all day) and a note. */
export function PersonalEventForm({ event, onSave, onDelete, onClose }: PersonalEventFormProps) {
  const ids = { title: useId(), date: useId(), start: useId(), end: useId(), note: useId() }
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(event?.date ?? '')
  const [start, setStart] = useState(event?.start ?? '')
  const [end, setEnd] = useState(event?.end ?? '')
  const [note, setNote] = useState(event?.note ?? '')
  const [problems, setProblems] = useState<string[]>([])

  function submit(submitted: FormEvent): void {
    submitted.preventDefault()
    const found = check({ title, date, start, end })
    setProblems(found)
    if (found.length > 0) return
    const text = note.trim()
    onSave({
      id: event?.id ?? newId('p'),
      title: title.trim(),
      date,
      ...(start !== '' && { start }),
      ...(start !== '' && end !== '' && { end }),
      ...(text !== '' && { note: text }),
    })
  }

  return (
    <Dialog title={event ? 'עריכת אירוע' : 'אירוע חדש'} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label htmlFor={ids.title} className={styles.label}>
            שם האירוע
          </label>
          <input id={ids.title} className={styles.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.date} className={styles.label}>
            תאריך
          </label>
          <input id={ids.date} type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor={ids.start} className={styles.label}>
              שעת התחלה (לא חובה)
            </label>
            <input id={ids.start} type="time" className={styles.input} value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor={ids.end} className={styles.label}>
              שעת סיום (לא חובה)
            </label>
            <input id={ids.end} type="time" className={styles.input} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.note} className={styles.label}>
            הערה (לא חובה)
          </label>
          <input id={ids.note} className={styles.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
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
    </Dialog>
  )
}
