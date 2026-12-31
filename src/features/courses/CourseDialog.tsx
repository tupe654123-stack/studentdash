import { useState, type FormEvent } from 'react'
import { useAppData } from '../../data/store'
import { COURSE_COLORS, nextCourseColor, suggestCourseCode, suggestCourseId } from '../../domain/courseDefaults'
import { MAX_TEXT_LENGTH } from '../../domain/limits'
import { termsOfSemester } from '../../domain/terms'
import { checkCourse } from '../../domain/timetableRules'
import type { Course } from '../../domain/types'
import { useTermView } from '../../hooks/useTermView'
import { Dialog } from '../../ui/Dialog/Dialog'
import fields from '../tasks/FormFields.module.css'
import { Field, FormActions, Problems } from '../tasks/FormParts'
import styles from './CourseDialog.module.css'
import { deleteCourseMessage } from './deleteCourseMessage'

/** What each colour of COURSE_COLORS is called, for screen readers. */
const COLOR_NAMES: Record<string, string> = {
  '#F5C842': 'צהוב',
  '#35D6B7': 'טורקיז',
  '#4AA3FF': 'כחול',
  '#FF7A8A': 'אדום',
  '#B48CFF': 'סגול',
  '#FF9F5A': 'כתום',
  '#7ED957': 'ירוק',
  '#F06FD3': 'ורוד',
  '#5ED0E8': 'תכלת',
  '#C9A66B': 'חום',
}

interface CourseDialogProps {
  /** Present when editing; absent when adding. */
  course?: Course
  onClose: () => void
  /** After the course was deleted (its page no longer exists). Defaults to onClose. */
  onDeleted?: () => void
}

/** Add, edit or delete one course: a name, a short code (made from the name when left empty) and a colour. */
export function CourseDialog({ course, onClose, onDeleted = onClose }: CourseDialogProps) {
  const { data, dispatch } = useAppData()
  const { shown } = useTermView()
  const [name, setName] = useState(course?.name ?? '')
  const [code, setCode] = useState(course?.code ?? '')
  const [color, setColor] = useState(course?.color ?? nextCourseColor(data.courses))
  const [problems, setProblems] = useState<string[]>([])

  const otherCodes = data.courses.filter((other) => other.id !== course?.id).map((other) => other.code)
  const suggestedCode = name.trim() === '' ? '' : suggestCourseCode(name, otherCodes)
  // An imported course may have a colour of its own: offer it too, so editing the name never changes the colour.
  const ownColor = course && !COURSE_COLORS.some((offered) => offered.toLowerCase() === course.color.toLowerCase()) ? [course.color] : []

  function submit(event: FormEvent): void {
    event.preventDefault()
    const finalCode = code.trim() || suggestedCode || suggestCourseCode(name, otherCodes)
    const id = course?.id ?? suggestCourseId(finalCode, data.courses.map((existing) => existing.id))
    const next: Course = { id, name: name.trim(), code: finalCode, color }
    const found = checkCourse(data, next, { editing: course !== undefined })
    setProblems(found)
    if (found.length > 0) return
    if (course) dispatch({ type: 'updateCourse', id, changes: { name: next.name, code: next.code, color } })
    else {
      // Added while looking at another semester: it belongs there. Otherwise it follows the dates of the weekly timetable.
      const elsewhere = !termsOfSemester(data.semester).includes(shown)
      dispatch({ type: 'addCourse', course: { ...next, ...(elsewhere && { terms: [shown] }) } })
    }
    onClose()
  }

  function remove(existing: Course): void {
    if (!window.confirm(deleteCourseMessage(data, existing))) return
    dispatch({ type: 'deleteCourse', id: existing.id })
    onDeleted()
  }

  return (
    <Dialog title={course ? 'עריכת קורס' : 'קורס חדש'} onClose={onClose}>
      <form className={fields.form} onSubmit={submit} noValidate>
        <Field label="שם הקורס">
          {(id) => <input id={id} className={fields.input} value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_TEXT_LENGTH} />}
        </Field>
        <Field label="קוד קצר (לא חובה)">
          {(id) => (
            <input id={id} dir="auto" className={fields.input} value={code} placeholder={suggestedCode} onChange={(event) => setCode(event.target.value)} maxLength={20} />
          )}
        </Field>
        <fieldset className={styles.colors}>
          <legend className={fields.label}>צבע</legend>
          <div className={styles.swatches}>
            {[...ownColor, ...COURSE_COLORS].map((offered) => (
              <label key={offered} className={styles.swatch} style={{ color: offered }}>
                <input
                  type="radio"
                  name="course-color"
                  className={styles.radio}
                  aria-label={COLOR_NAMES[offered] ?? 'הצבע הנוכחי'}
                  checked={offered.toLowerCase() === color.toLowerCase()}
                  onChange={() => setColor(offered)}
                />
                <span className={styles.dot} aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>
        <Problems problems={problems} />
        <FormActions onClose={onClose} onDelete={course ? () => remove(course) : undefined} />
      </form>
    </Dialog>
  )
}
