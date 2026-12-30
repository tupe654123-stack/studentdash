import { useState, type FormEvent } from 'react'
import { useAppData } from '../../data/store'
import { checkSemester } from '../../domain/timetableRules'
import { Dialog } from '../../ui/Dialog/Dialog'
import fields from '../tasks/FormFields.module.css'
import { Field, FormActions, Problems } from '../tasks/FormParts'

/** Change the first and last day of the semester. Weekly classes repeat only between them; nothing else is touched. */
export function SemesterDialog({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useAppData()
  const [start, setStart] = useState(data.semester.start)
  const [end, setEnd] = useState(data.semester.end)
  const [problems, setProblems] = useState<string[]>([])

  function submit(event: FormEvent): void {
    event.preventDefault()
    const semester = { start, end }
    const found = checkSemester(semester)
    setProblems(found)
    if (found.length > 0) return
    dispatch({ type: 'setSemester', semester })
    onClose()
  }

  return (
    <Dialog title="תאריכי הסמסטר" onClose={onClose}>
      <form className={fields.form} onSubmit={submit} noValidate>
        <p className={fields.notice}>השיעורים השבועיים מופיעים רק בין התאריכים האלה. מבחנים ומטלות לא משתנים.</p>
        <div className={fields.row}>
          <Field label="היום הראשון">
            {(id) => <input id={id} type="date" className={fields.input} value={start} onChange={(event) => setStart(event.target.value)} />}
          </Field>
          <Field label="היום האחרון">
            {(id) => <input id={id} type="date" className={fields.input} value={end} onChange={(event) => setEnd(event.target.value)} />}
          </Field>
        </div>
        <Problems problems={problems} />
        <FormActions onClose={onClose} />
      </form>
    </Dialog>
  )
}
