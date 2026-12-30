import { useState } from 'react'
import { decodePackText } from '../../data/packText'
import { useAppData } from '../../data/store'
import type { CoursePack } from '../../domain/coursePack'
import { groupsOf, packCourseId, planPackImport } from '../../domain/packImport'
import type { AppData } from '../../domain/types'
import { useActivity } from '../../hooks/useActivity'
import { Reveal } from '../../ui/Reveal/Reveal'
import { countsLabel } from './packLabels'
import styles from './SettingsScreen.module.css'

const MAX_ERRORS_SHOWN = 5

type Known = 'new' | 'update' | 'sameName'

/** How a pack's course relates to what the student already has. */
function known(data: AppData, pack: CoursePack, key: string, name: string): Known {
  if (data.isSample) return 'new'
  if (data.courses.some((course) => course.id === packCourseId(pack, key))) return 'update'
  return data.courses.some((course) => course.name.trim() === name.trim()) ? 'sameName' : 'new'
}

const KNOWN_NOTE: Record<Known, string> = { new: '', update: ' · כבר אצלך, יתעדכן', sameName: ' · כבר יש לך קורס בשם הזה' }

/** Paste a friend's pack, see what is in it, choose courses and groups, and only then add them. */
export function PackImportCard({ revealIndex }: { revealIndex: number }) {
  const { data, dispatch, saveFailed } = useAppData()
  const { begin } = useActivity()
  const [pasted, setPasted] = useState('')
  const [pack, setPack] = useState<CoursePack | null>(null)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [groups, setGroups] = useState<Readonly<Record<string, string>>>({})
  const [useSemester, setUseSemester] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [done, setDone] = useState('')

  async function check(): Promise<void> {
    setDone('')
    setErrors([])
    setPack(null)
    const end = begin('בודק את החבילה')
    try {
      const result = await decodePackText(pasted)
      if (!result.ok) {
        setErrors(result.errors)
        return
      }
      setPack(result.pack)
      // A course the student typed in by hand starts unticked, so it does not end up there twice.
      setSelected(result.pack.courses.filter((course) => known(data, result.pack, course.key, course.name) !== 'sameName').map((course) => course.key))
      setGroups({})
      setUseSemester(false)
    } finally {
      end()
    }
  }

  function importSelected(from: CoursePack): void {
    const plan = planPackImport(data, from, { courseKeys: from.courses.map((course) => course.key).filter((key) => selected.includes(key)), groups, useSemester })
    if (!plan.ok) {
      setErrors(plan.problems)
      return
    }
    dispatch({ type: 'replaceAll', data: plan.data })
    const { added, updated } = plan.summary
    setDone([added > 0 ? `נוספו ${added} קורסים` : '', updated > 0 ? `עודכנו ${updated} קורסים` : ''].filter(Boolean).join(', '))
    setErrors([])
    setPack(null)
    setPasted('')
  }

  function toggle(key: string): void {
    setSelected((current) => (current.includes(key) ? current.filter((other) => other !== key) : [...current, key]))
    setErrors([])
  }

  const otherDates = pack !== null && !data.isSample && (pack.semester.start !== data.semester.start || pack.semester.end !== data.semester.end)

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>קבלת קורסים מחבר</h2>
      <p className={styles.text}>מדביקים כאן את הטקסט שקיבלת, רואים מה יש בחבילה ובוחרים מה להוסיף.</p>
      <label className={styles.packField}>
        טקסט החבילה
        <textarea
          className={styles.textarea}
          dir="ltr"
          rows={4}
          placeholder="UniDash:..."
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={pasted}
          onChange={(event) => {
            setPasted(event.target.value)
            setPack(null)
            setErrors([])
            setDone('')
          }}
        />
      </label>
      <button type="button" className={pack === null ? styles.primary : styles.secondaryButton} disabled={pasted.trim() === ''} onClick={() => void check()}>
        בדיקת החבילה
      </button>
      {pack !== null && (
        <>
          <p className={styles.heading}>{pack.title}</p>
          <p className={styles.text}>
            {pack.institution} · <bdi className="mono">{pack.semester.start}</bdi> עד <bdi className="mono">{pack.semester.end}</bdi>
          </p>
          <ul className={styles.icsList}>
            {pack.courses.map((course) => {
              const options = groupsOf(pack, course.key)
              const group = groups[course.key]
              const meetings = pack.meetings.filter((item) => item.course === course.key && (item.group === undefined || item.group === group)).length
              return (
                <li key={course.key} className={styles.icsRow}>
                  <label className={styles.icsPick}>
                    <input type="checkbox" aria-label={course.name} checked={selected.includes(course.key)} onChange={() => toggle(course.key)} />
                    <span className={styles.icsText}>
                      <span className={styles.icsTitle}>{course.name}</span>
                      <span className={styles.icsWhen}>
                        {countsLabel(meetings, pack.exams.filter((item) => item.course === course.key).length)}
                        {KNOWN_NOTE[known(data, pack, course.key, course.name)]}
                      </span>
                    </span>
                  </label>
                  {options.length > 0 && selected.includes(course.key) && (
                    <select
                      className={styles.icsSelect}
                      aria-label={`קבוצה: ${course.name}`}
                      value={group ?? ''}
                      onChange={(event) => {
                        const value = event.target.value
                        setGroups((current) => ({ ...current, [course.key]: value }))
                        setErrors([])
                      }}
                    >
                      <option value="">בחירת קבוצה</option>
                      {options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              )
            })}
          </ul>
          {pack.breaks.length > 0 && <p className={styles.text}>חופשות שיתווספו: {pack.breaks.map((item) => item.label).join(', ')}</p>}
          {otherDates && (
            <label className={styles.checkRow}>
              <input type="checkbox" checked={useSemester} onChange={(event) => setUseSemester(event.target.checked)} />
              <span>
                להחליף גם את תאריכי הסמסטר שלי (<bdi className="mono">{data.semester.start}</bdi> עד <bdi className="mono">{data.semester.end}</bdi>)
              </span>
            </label>
          )}
          {data.isSample && <p className={styles.text}>נתוני הדוגמה יימחקו ובמקומם יופיעו הקורסים האלה.</p>}
          <button type="button" className={styles.primary} disabled={selected.length === 0} onClick={() => importSelected(pack)}>
            הוספת הקורסים המסומנים
          </button>
        </>
      )}
      {done !== '' && !saveFailed && (
        <p role="status" className={styles.success}>
          {done}
        </p>
      )}
      {errors.length > 0 && (
        <div role="alert" className={styles.error}>
          <strong>לא ניתן להוסיף את החבילה. שום דבר לא השתנה.</strong>
          <ul className={styles.errorList}>
            {errors.slice(0, MAX_ERRORS_SHOWN).map((message) => (
              <li key={message} dir="auto">
                {message}
              </li>
            ))}
          </ul>
          {errors.length > MAX_ERRORS_SHOWN && <span>ועוד {errors.length - MAX_ERRORS_SHOWN} שגיאות</span>}
        </div>
      )}
    </Reveal>
  )
}
