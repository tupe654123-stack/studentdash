import { useState, type FormEvent } from 'react'
import { useAppData } from '../../data/store'
import { checkMeeting, meetingKey } from '../../domain/timetableRules'
import type { Building, ClassMeeting } from '../../domain/types'
import { Dialog } from '../../ui/Dialog/Dialog'
import { weekdayNameByIndex } from '../../ui/format'
import fields from '../tasks/FormFields.module.css'
import { Field, FormActions, NoCourses, PlaceFields, Problems } from '../tasks/FormParts'

const WEEKDAYS: ReadonlyArray<ClassMeeting['weekday']> = [0, 1, 2, 3, 4, 5, 6]

interface MeetingDialogProps {
  /** Present when editing; absent when adding. */
  meeting?: ClassMeeting
  /** Filled in for a new class. */
  courseId?: string
  weekday?: ClassMeeting['weekday']
  onClose: () => void
}

/** Add, edit or delete one weekly class. The same class repeats every week until the semester ends. */
export function MeetingDialog({ meeting, courseId, weekday, onClose }: MeetingDialogProps) {
  const { data, dispatch } = useAppData()
  const [course, setCourse] = useState(meeting?.courseId ?? courseId ?? data.courses[0]?.id ?? '')
  const [day, setDay] = useState<ClassMeeting['weekday']>(meeting?.weekday ?? weekday ?? 0)
  const [start, setStart] = useState(meeting?.start ?? '')
  const [end, setEnd] = useState(meeting?.end ?? '')
  const [room, setRoom] = useState(meeting?.room ?? '')
  const [building, setBuilding] = useState<Building | ''>(meeting?.building ?? '')
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const place = { ...(room.trim() !== '' && { room: room.trim() }), ...(building !== '' && { building }) }
    const next: ClassMeeting = { courseId: course, weekday: day, start, end, ...place }
    const key = meeting && meetingKey(meeting)
    const found = checkMeeting(data, next, { replacing: key })
    setProblems(found)
    if (found.length > 0) return
    // A cleared room or building must really disappear, so both are always sent (undefined removes them).
    if (key !== undefined) dispatch({ type: 'updateMeeting', key, changes: { room: undefined, building: undefined, ...next } })
    else dispatch({ type: 'addMeeting', meeting: next })
    onClose()
  }

  function remove(existing: ClassMeeting): void {
    if (!window.confirm('למחוק את השיעור מכל השבועות? אי אפשר לשחזר אותו.')) return
    dispatch({ type: 'deleteMeeting', key: meetingKey(existing) })
    onClose()
  }

  return (
    <Dialog title={meeting ? 'עריכת שיעור' : 'שיעור חדש'} onClose={onClose}>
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
          <Field label="יום">
            {(id) => (
              <select id={id} className={fields.input} value={day} onChange={(event) => setDay(Number(event.target.value) as ClassMeeting['weekday'])}>
                {WEEKDAYS.map((index) => (
                  <option key={index} value={index}>
                    {weekdayNameByIndex(index)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className={fields.row}>
            <Field label="שעת התחלה">
              {(id) => <input id={id} type="time" className={fields.input} value={start} onChange={(event) => setStart(event.target.value)} />}
            </Field>
            <Field label="שעת סיום">
              {(id) => <input id={id} type="time" className={fields.input} value={end} onChange={(event) => setEnd(event.target.value)} />}
            </Field>
          </div>
          <PlaceFields room={room} building={building} onRoom={setRoom} onBuilding={setBuilding} />
          <Problems problems={problems} />
          <FormActions onClose={onClose} onDelete={meeting ? () => remove(meeting) : undefined} />
        </form>
      )}
    </Dialog>
  )
}
