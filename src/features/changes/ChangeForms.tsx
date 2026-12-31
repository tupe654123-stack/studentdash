// The three forms of the changes screen. Each one builds an item and asks domain/timetableRules.ts whether it is fine,
// the same rules the reducer uses, so whatever is saved here also loads back.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { remainingDates } from '../../domain/schedule'
import { parseLocalDate } from '../../domain/time'
import { checkBreak, checkException, checkExtraClass, meetingKey } from '../../domain/timetableRules'
import type { AppData, Break, Building, ClassException, ExtraClass } from '../../domain/types'
import { Dialog } from '../../ui/Dialog/Dialog'
import { formatDateHeading, weekdayNameByIndex } from '../../ui/format'
import fields from '../tasks/FormFields.module.css'
import { newId } from '../tasks/newId'
import styles from './ChangesScreen.module.css'

const BUILDINGS: readonly Building[] = ['A', 'B', 'C']

interface FormProps<T> {
  data: AppData
  onSave: (item: T) => void
  onClose: () => void
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className={fields.field}>
      <label htmlFor={id} className={fields.label}>
        {label}
      </label>
      {children}
    </div>
  )
}

interface PlaceFieldsProps {
  room: string
  building: Building | ''
  /** What choosing no building means here. */
  noBuilding: string
  onRoom: (room: string) => void
  onBuilding: (building: Building | '') => void
}

function PlaceFields({ room, building, noBuilding, onRoom, onBuilding }: PlaceFieldsProps) {
  const ids = { room: useId(), building: useId() }
  return (
    <div className={fields.row}>
      <Field id={ids.room} label="חדר">
        <input id={ids.room} className={fields.input} value={room} onChange={(event) => onRoom(event.target.value)} maxLength={200} />
      </Field>
      <Field id={ids.building} label="בניין">
        <select id={ids.building} className={fields.input} value={building} onChange={(event) => onBuilding(event.target.value as Building | '')}>
          <option value="">{noBuilding}</option>
          {BUILDINGS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

/** The room and building as stored: an empty field is left out. */
function place(room: string, building: Building | ''): { room?: string; building?: Building } {
  return { ...(room.trim() !== '' && { room: room.trim() }), ...(building !== '' && { building }) }
}

function FormEnd({ problems, onClose }: { problems: string[]; onClose: () => void }) {
  return (
    <>
      {problems.length > 0 && (
        <ul role="alert" className={fields.error}>
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <div className={fields.actions}>
        <button type="submit" className={fields.primary}>
          שמור
        </button>
        <button type="button" className={fields.secondary} onClick={onClose}>
          ביטול
        </button>
      </div>
    </>
  )
}

/** Shown instead of a form that has nothing to choose from. */
function NothingToChoose({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <>
      <p className={fields.notice}>{text}</p>
      <div className={fields.actions}>
        <button type="button" className={fields.secondary} onClick={onClose}>
          סגור
        </button>
      </div>
    </>
  )
}

/** Cancel one date of a weekly class, or give that date another room. Only dates on which the class is planned can be picked. */
export function ClassChangeForm({ data, now, onSave, onClose }: FormProps<ClassException> & { now: Date }) {
  const ids = { meeting: useId(), date: useId() }
  const choices = data.meetings
    .map((meeting) => ({ meeting, key: meetingKey(meeting), dates: remainingDates(data, meeting, now) }))
    .filter((choice) => choice.dates.length > 0)
    .sort((a, b) => a.meeting.weekday - b.meeting.weekday || a.meeting.start.localeCompare(b.meeting.start))
  const [key, setKey] = useState(choices[0]?.key ?? '')
  const [pickedDate, setPickedDate] = useState('')
  const [kind, setKind] = useState<ClassException['kind']>('cancelled')
  const [room, setRoom] = useState('')
  const [building, setBuilding] = useState<Building | ''>('')
  const [problems, setProblems] = useState<string[]>([])

  const choice = choices.find((candidate) => candidate.key === key) ?? choices[0]
  if (!choice) {
    return (
      <Dialog title="שינוי בשיעור" onClose={onClose}>
        <NothingToChoose text="אין שיעורים שבועיים קרובים שאפשר לשנות." onClose={onClose} />
      </Dialog>
    )
  }
  const { meeting, dates } = choice
  // Another class has other dates: a date that does not fit it falls back to its nearest one.
  const date = dates.includes(pickedDate) ? pickedDate : dates[0]
  const courseName = (courseId: string) => data.courses.find((course) => course.id === courseId)?.name ?? ''
  const existing = data.exceptions.find((item) => meetingKey(item) === choice.key && item.date === date)

  function submit(event: FormEvent): void {
    event.preventDefault()
    const exception: ClassException = {
      courseId: meeting.courseId,
      weekday: meeting.weekday,
      start: meeting.start,
      date,
      kind,
      ...(kind === 'changed' && place(room, building)),
    }
    const found = checkException(data, exception)
    setProblems(found)
    if (found.length === 0) onSave(exception)
  }

  return (
    <Dialog title="שינוי בשיעור" onClose={onClose}>
      <form className={fields.form} onSubmit={submit} noValidate>
        <Field id={ids.meeting} label="שיעור">
          <select id={ids.meeting} className={fields.input} value={choice.key} onChange={(event) => setKey(event.target.value)}>
            {choices.map((item) => (
              <option key={item.key} value={item.key}>
                {`${courseName(item.meeting.courseId)}, ${weekdayNameByIndex(item.meeting.weekday)} ${item.meeting.start}`}
              </option>
            ))}
          </select>
        </Field>
        <Field id={ids.date} label="תאריך">
          <select id={ids.date} className={fields.input} value={date} onChange={(event) => setPickedDate(event.target.value)}>
            {dates.map((iso) => (
              <option key={iso} value={iso}>
                {formatDateHeading(parseLocalDate(iso))}
              </option>
            ))}
          </select>
        </Field>
        <fieldset className={styles.kinds}>
          <legend className={fields.label}>מה השתנה?</legend>
          <label className={styles.kind}>
            <input type="radio" name="kind" checked={kind === 'cancelled'} onChange={() => setKind('cancelled')} />
            השיעור בוטל
          </label>
          <label className={styles.kind}>
            <input type="radio" name="kind" checked={kind === 'changed'} onChange={() => setKind('changed')} />
            החדר השתנה
          </label>
        </fieldset>
        {kind === 'changed' && <PlaceFields room={room} building={building} noBuilding="ללא שינוי" onRoom={setRoom} onBuilding={setBuilding} />}
        {existing && <p className={fields.notice}>כבר יש שינוי לשיעור הזה בתאריך הזה. השמירה תחליף אותו.</p>}
        <FormEnd problems={problems} onClose={onClose} />
      </form>
    </Dialog>
  )
}

/** Add a one-time makeup class. */
export function ExtraClassForm({ data, onSave, onClose }: FormProps<ExtraClass>) {
  const ids = { course: useId(), date: useId(), start: useId(), end: useId() }
  const [courseId, setCourseId] = useState(data.courses[0]?.id ?? '')
  const [date, setDate] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [room, setRoom] = useState('')
  const [building, setBuilding] = useState<Building | ''>('')
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const extraClass: ExtraClass = { id: newId('x'), courseId, date, start, end, ...place(room, building) }
    const found = checkExtraClass(data, extraClass)
    setProblems(found)
    if (found.length === 0) onSave(extraClass)
  }

  return (
    <Dialog title="שיעור השלמה" onClose={onClose}>
      {data.courses.length === 0 ? (
        <NothingToChoose text="אין קורסים עדיין. צריך קורס כדי להוסיף לו שיעור השלמה." onClose={onClose} />
      ) : (
        <form className={fields.form} onSubmit={submit} noValidate>
          <Field id={ids.course} label="קורס">
            <select id={ids.course} className={fields.input} value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              {data.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id={ids.date} label="תאריך">
            <input id={ids.date} type="date" className={fields.input} value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <div className={fields.row}>
            <Field id={ids.start} label="שעת התחלה">
              <input id={ids.start} type="time" className={fields.input} value={start} onChange={(event) => setStart(event.target.value)} />
            </Field>
            <Field id={ids.end} label="שעת סיום">
              <input id={ids.end} type="time" className={fields.input} value={end} onChange={(event) => setEnd(event.target.value)} />
            </Field>
          </div>
          <PlaceFields room={room} building={building} noBuilding="לא צוין" onRoom={setRoom} onBuilding={setBuilding} />
          <FormEnd problems={problems} onClose={onClose} />
        </form>
      )}
    </Dialog>
  )
}

/** Add a holiday: weekly classes do not happen between the two dates, both included. */
export function BreakForm({ data, onSave, onClose }: FormProps<Break>) {
  const ids = { label: useId(), from: useId(), to: useId() }
  const [label, setLabel] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const period: Break = { label: label.trim(), from, to: to || from } // one day off: the last day may stay empty
    const found = checkBreak(data, period)
    // A break has no id and is deleted by its dates, so two with the same dates could not be told apart.
    if (data.breaks.some((other) => other.from === period.from && other.to === period.to)) found.push('כבר יש חופשה בתאריכים האלה')
    setProblems(found)
    if (found.length === 0) onSave(period)
  }

  return (
    <Dialog title="חופשה" onClose={onClose}>
      <form className={fields.form} onSubmit={submit} noValidate>
        <Field id={ids.label} label="שם החופשה">
          <input id={ids.label} className={fields.input} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={200} />
        </Field>
        <div className={fields.row}>
          <Field id={ids.from} label="מתאריך">
            <input id={ids.from} type="date" className={fields.input} value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field id={ids.to} label="עד תאריך (לא חובה)">
            <input id={ids.to} type="date" className={fields.input} value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
        </div>
        <FormEnd problems={problems} onClose={onClose} />
      </form>
    </Dialog>
  )
}
