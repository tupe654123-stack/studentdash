import { useState, type ChangeEvent } from 'react'
import { useAppData } from '../../data/store'
import { parseIcs } from '../../domain/icsImport'
import { useActivity } from '../../hooks/useActivity'
import { useNow } from '../../hooks/useNow'
import { Reveal } from '../../ui/Reveal/Reveal'
import { MAX_USER_ITEMS } from '../../domain/limits'
import { buildRows, planImport, type ReviewRow, type RowKind } from './icsRows'
import styles from './SettingsScreen.module.css'

/** A calendar file bigger than this is refused before it is read. */
const MAX_FILE_BYTES = 3_000_000

/** Load events from a calendar file (.ics) of any college or calendar app, review them, and add the ones you want. */
export function IcsImportCard({ revealIndex }: { revealIndex: number }) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const { begin } = useActivity()
  const [rows, setRows] = useState<ReviewRow[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setDone('')
    const end = begin('קורא את קובץ היומן')
    try {
      if (file.size > MAX_FILE_BYTES) {
        setRows([])
        setError('הקובץ גדול מדי')
        return
      }
      const result = parseIcs(await file.text())
      if (result.error) {
        setRows([])
        setError(result.error)
      } else if (result.events.length === 0) {
        setRows([])
        setError('לא נמצאו אירועים בקובץ. ודא שזה קובץ יומן (.ics).')
      } else {
        setError('')
        setRows(buildRows(result.events, data, now))
      }
    } finally {
      end()
      input.value = ''
    }
  }

  const change = (index: number, changes: Partial<ReviewRow>): void =>
    setRows((current) => current.map((row, position) => (position === index ? { ...row, ...changes } : row)))

  function importSelected(): void {
    const plan = planImport(rows, data)
    plan.actions.forEach((action) => dispatch(action))
    const parts = [
      plan.added.assignments + plan.added.events > 0 ? `נוספו ${plan.added.assignments} מטלות ו-${plan.added.events} אירועים` : '',
      plan.updated > 0 ? `עודכנו ${plan.updated}` : '',
      plan.skippedForLimit > 0 ? `${plan.skippedForLimit} לא נוספו כי הרשימה מלאה (מקסימום ${MAX_USER_ITEMS})` : '',
    ].filter(Boolean)
    setDone(parts.join(', '))
    setRows([])
  }

  const selectedCount = rows.filter((row) => row.selected).length

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>טעינה מקובץ יומן</h2>
      <p className={styles.text}>
        קובץ יומן (.ics) אפשר להוריד מכמעט כל אתר מכללה, מהמודל או מיומן גוגל. תראה מה נמצא בו ותבחר מה להוסיף.
      </p>
      <label className={styles.secondary}>
        בחירת קובץ יומן
        <input type="file" accept="text/calendar,.ics" className={styles.fileInput} onChange={(event) => void onFileChosen(event)} />
      </label>
      {error !== '' && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {done !== '' && (
        <p role="status" className={styles.success}>
          {done}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <p className={styles.heading}>{`נמצאו ${rows.length} אירועים`}</p>
          <ul className={styles.icsList}>
            {rows.map((row, index) => (
              <li key={`${row.event.uid}-${index}`} className={styles.icsRow}>
                <label className={styles.icsPick}>
                  <input
                    type="checkbox"
                    checked={row.selected}
                    aria-label={row.event.summary}
                    onChange={(event) => change(index, { selected: event.target.checked })}
                  />
                  <span className={styles.icsText}>
                    <span className={styles.icsTitle}>{row.event.summary}</span>
                    <span className={styles.icsWhen}>
                      <bdi className="mono">
                        {row.event.date}
                        {row.event.start ? ` ${row.event.start}` : ''}
                      </bdi>
                      {row.event.repeats && ' · חוזר (נקרא התאריך הראשון)'}
                    </span>
                  </span>
                </label>
                <select
                  className={styles.icsSelect}
                  aria-label={`סוג: ${row.event.summary}`}
                  value={row.kind}
                  onChange={(event) => change(index, { kind: event.target.value as RowKind })}
                >
                  {data.courses.length > 0 && <option value="assignment">מטלה</option>}
                  <option value="event">אירוע</option>
                </select>
                {row.kind === 'assignment' && (
                  <select
                    className={styles.icsSelect}
                    aria-label={`קורס: ${row.event.summary}`}
                    value={row.courseId}
                    onChange={(event) => change(index, { courseId: event.target.value })}
                  >
                    {data.courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.name}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className={styles.primary} disabled={selectedCount === 0} onClick={importSelected}>
            ייבא את המסומנים
          </button>
        </>
      )}
    </Reveal>
  )
}
