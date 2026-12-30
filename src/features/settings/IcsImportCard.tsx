import { useState, type ChangeEvent } from 'react'
import { useAppData } from '../../data/store'
import { parseIcs } from '../../domain/icsImport'
import { useActivity } from '../../hooks/useActivity'
import { useNow } from '../../hooks/useNow'
import { Reveal } from '../../ui/Reveal/Reveal'
import { MAX_USER_ITEMS } from '../../domain/limits'
import type { CollegeClass } from '../../domain/collegeClasses'
import { localMinute } from '../../data/calendarSync'
import { isoDate } from '../../domain/schedule'
import { buildRows, groupRows, planCollegeImport, splitClasses, type ReviewRow, type RowKind } from './icsRows'
import styles from './SettingsScreen.module.css'

/** A calendar file bigger than this is refused before it is read. */
const MAX_FILE_BYTES = 3_000_000

/** Up to this many rows every group starts open, and there is nothing to search. */
const SHORT_LIST = 12

/** Load events from a calendar file (.ics) of any college or calendar app, review them, and add the ones you want. */
export function IcsImportCard({ revealIndex }: { revealIndex: number }) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const { begin } = useActivity()
  const [rows, setRows] = useState<ReviewRow[]>([])
  const [classes, setClasses] = useState<CollegeClass[]>([])
  const [withClasses, setWithClasses] = useState(true)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setDone('')
    setRows([])
    setClasses([])
    setSearch('')
    const end = begin('קורא את קובץ היומן')
    try {
      if (file.size > MAX_FILE_BYTES) {
        setError('הקובץ גדול מדי')
        return
      }
      const result = parseIcs(await file.text())
      if (result.error) {
        setError(result.error)
      } else if (result.events.length === 0) {
        setError('לא נמצאו אירועים בקובץ. ודא שזה קובץ יומן (.ics).')
      } else {
        setError('')
        const split = splitClasses(result.events, data)
        setRows(buildRows(split.others, data, now, split.classes))
        // Only classes from today on can still be shown.
        setClasses(split.classes.some((item) => item.date >= isoDate(now)) ? split.classes : [])
        setWithClasses(true)
      }
    } finally {
      end()
      input.value = ''
    }
  }

  const change = (index: number, changes: Partial<ReviewRow>): void =>
    setRows((current) => current.map((row, position) => (position === index ? { ...row, ...changes } : row)))

  function importSelected(): void {
    const takeClasses = withClasses && classes.length > 0
    const { college, action, plan } = planCollegeImport(rows, takeClasses ? classes : [], data, localMinute(now.getTime()))
    if (action) dispatch(action)
    plan.actions.forEach((next) => dispatch(next))
    const assignments = college.added + plan.added.assignments
    const updated = college.updated + plan.updated
    const parts = [
      takeClasses ? 'זמני השיעורים עודכנו' : '',
      assignments + plan.added.events > 0 ? `נוספו ${assignments} מטלות ו-${plan.added.events} אירועים` : '',
      college.exams > 0 ? `מבחנים שנוספו או עודכנו: ${college.exams}` : '',
      updated > 0 ? `עודכנו ${updated}` : '',
      plan.skippedForLimit > 0 ? `${plan.skippedForLimit} לא נוספו כי הרשימה מלאה (מקסימום ${MAX_USER_ITEMS})` : '',
    ].filter(Boolean)
    setDone(parts.join(', ') || 'אין מה לעדכן: הכול כבר באפליקציה, או שמועד ההגשה עבר.')
    setRows([])
    setClasses([])
  }

  const selectedCount = rows.filter((row) => row.selected).length + (withClasses ? classes.length : 0)
  const groups = groupRows(rows, search)
  const total = rows.length + classes.length
  const open = rows.length <= SHORT_LIST || search.trim() !== ''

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
      {total > 0 && (
        <>
          <p className={styles.heading}>{`נמצאו ${total} אירועים`}</p>
          <p className={styles.text}>זו רק תצוגה מקדימה. שום דבר לא נשמר עד שלוחצים על "ייבא את המסומנים".</p>
          {classes.length > 0 && (
            <label className={styles.checkRow}>
              <input type="checkbox" checked={withClasses} onChange={(event) => setWithClasses(event.target.checked)} />
              {`זמני השיעורים (${classes.length} מפגשים)`}
            </label>
          )}
          {rows.length > SHORT_LIST && (
            <input
              type="search"
              className={styles.icsSelect}
              aria-label="חיפוש ברשימה"
              placeholder="חיפוש לפי קורס, מטלה או תאריך"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          {groups.length === 0 && search.trim() !== '' && <p className={styles.text}>לא נמצאה שורה מתאימה.</p>}
          {groups.map((group) => (
            <details key={`${group.title}-${open}`} className={styles.icsGroup} open={open || group.title === 'מטלות' || group.title === 'מבחנים'}>
              <summary>{`${group.title} (${group.rows.length})`}</summary>
              <ul className={styles.icsList}>
                {group.rows.map(({ row, index }) => (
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
                          {(row.college ?? row.exam) && ` · ${(row.college ?? row.exam)!.course}`}
                          {row.event.repeats && ' · חוזר (נקרא התאריך הראשון)'}
                        </span>
                      </span>
                    </label>
                    {!row.college && !row.exam && (
                      <select
                        className={styles.icsSelect}
                        aria-label={`סוג: ${row.event.summary}`}
                        value={row.kind}
                        onChange={(event) => change(index, { kind: event.target.value as RowKind })}
                      >
                        {data.courses.length > 0 && <option value="assignment">מטלה</option>}
                        <option value="event">אירוע</option>
                      </select>
                    )}
                    {!row.college && !row.exam && row.kind === 'assignment' && (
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
            </details>
          ))}
          <button type="button" className={styles.primary} disabled={selectedCount === 0} onClick={importSelected}>
            ייבא את המסומנים
          </button>
        </>
      )}
    </Reveal>
  )
}
