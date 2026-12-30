import { useState, type FormEvent } from 'react'
import { useAppData } from '../../data/store'
import { checkExam } from '../../domain/timetableRules'
import type { Building, Exam } from '../../domain/types'
import { Dialog } from '../../ui/Dialog/Dialog'
import fields from '../tasks/FormFields.module.css'
import { Field, FormActions, NoCourses, PlaceFields, Problems } from '../tasks/FormParts'
import { newId } from '../tasks/newId'

interface ExamDialogProps {
  /** Present when editing; absent when adding. */
  exam?: Exam
  /** Filled in for a new exam. */
  courseId?: string
  onClose: () => void
}

/** Add, edit or delete one exam. Only the course and the date are required. */
export function ExamDialog({ exam, courseId, onClose }: ExamDialogProps) {
  const { data, dispatch } = useAppData()
  const [course, setCourse] = useState(exam?.courseId ?? courseId ?? data.courses[0]?.id ?? '')
  const [date, setDate] = useState(exam?.date ?? '')
  const [start, setStart] = useState(exam?.start ?? '')
  const [moed, setMoed] = useState<NonNullable<Exam['moed']> | ''>(exam?.moed ?? '')
  const [room, setRoom] = useState(exam?.room ?? '')
  const [building, setBuilding] = useState<Building | ''>(exam?.building ?? '')
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const next: Exam = {
      id: exam?.id ?? newId('e'),
      courseId: course,
      date,
      ...(start !== '' && { start }),
      ...(moed !== '' && { moed }),
      ...(room.trim() !== '' && { room: room.trim() }),
      ...(building !== '' && { building }),
    }
    const found = date === '' ? ['נא להזין תאריך'] : checkExam(data, next, { editing: exam !== undefined })
    setProblems(found)
    if (found.length > 0) return
    if (exam) {
      const { id, ...changes } = next
      // Fields the user cleared must really disappear, so every optional field is sent (undefined removes it).
      dispatch({ type: 'updateExam', id, changes: { start: undefined, moed: undefined, room: undefined, building: undefined, ...changes } })
    } else {
      dispatch({ type: 'addExam', exam: next })
    }
    onClose()
  }

  function remove(existing: Exam): void {
    if (!window.confirm('למחוק את המבחן? אי אפשר לשחזר אותו.')) return
    dispatch({ type: 'deleteExam', id: existing.id })
    onClose()
  }

  return (
    <Dialog title={exam ? 'עריכת מבחן' : 'מבחן חדש'} onClose={onClose}>
      {data.courses.length === 0 ? (
        <NoCourses onClose={onClose} />
      ) : (
        <form className={fields.form} onSubmit={submit} noValidate>
          <Field label="קורס">
            {(id) => (
              <select id={id} className={fields.input} value={course} onChange={(event) => setCourse(event.target.value)}>
                {data.courses.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className={fields.row}>
            <Field label="תאריך">
              {(id) => <input id={id} type="date" className={fields.input} value={date} onChange={(event) => setDate(event.target.value)} />}
            </Field>
            <Field label="שעה (לא חובה)">
              {(id) => <input id={id} type="time" className={fields.input} value={start} onChange={(event) => setStart(event.target.value)} />}
            </Field>
          </div>
          <Field label="מועד (לא חובה)">
            {(id) => (
              <select id={id} className={fields.input} value={moed} onChange={(event) => setMoed(event.target.value as typeof moed)}>
                <option value="">ללא</option>
                <option value="A">מועד א׳</option>
                <option value="B">מועד ב׳</option>
              </select>
            )}
          </Field>
          <PlaceFields room={room} building={building} onRoom={setRoom} onBuilding={setBuilding} />
          <Problems problems={problems} />
          <FormActions onClose={onClose} onDelete={exam ? () => remove(exam) : undefined} />
        </form>
      )}
    </Dialog>
  )
}
