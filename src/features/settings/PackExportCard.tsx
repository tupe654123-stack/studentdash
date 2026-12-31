import { useState } from 'react'
import { loadPackDetails, savePackDetails, tidyPackDetails, type PackDetails } from '../../data/packMeta'
import { encodePackText } from '../../data/packText'
import { useAppData } from '../../data/store'
import { buildCoursePack, PACK_TERM_LABELS, PACK_TERMS, packTitle, packYearLabel, type PackTerm } from '../../domain/coursePack'
import { MAX_TEXT_LENGTH } from '../../domain/limits'
import { isTaughtIn } from '../../domain/terms'
import type { Break } from '../../domain/types'
import { useActivity } from '../../hooks/useActivity'
import { countsLabel } from './packLabels'
import styles from './SettingsScreen.module.css'

const YEARS = [1, 2, 3, 4, 5, 6, 7]

const breakKey = (item: Break): string => `${item.from}|${item.to}`

/** Turns chosen courses into text a friend can paste into their own app. */
export function PackExportCard() {
  const { data, storage } = useAppData()
  const { begin } = useActivity()
  const [details, setDetails] = useState<PackDetails>(() => loadPackDetails(storage))
  // Courses the user took OUT (so a course added later is included), but breaks the user put IN: their names are free text.
  const [skipped, setSkipped] = useState<readonly string[]>([])
  const [breaks, setBreaks] = useState<readonly string[]>([])
  const [ready, setReady] = useState<{ text: string; from: unknown } | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [note, setNote] = useState('')

  /** Every change makes the prepared text out of date, so it disappears. */
  function reset(): void {
    setReady(null)
    setErrors([])
    setNote('')
  }

  function change(changes: Partial<PackDetails>): void {
    setDetails((current) => ({ ...current, ...changes }))
    reset()
  }

  const toggle = (list: readonly string[], item: string): string[] => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item])

  // A pack is one semester: the one whose dates and weekly classes go into it.
  const courses = data.courses.filter((course) => isTaughtIn(data.semester, course))
  const courseIds = courses.filter((course) => !skipped.includes(course.id)).map((course) => course.id)
  const tidy = tidyPackDetails(details)
  const canPrepare = courseIds.length > 0 && tidy.institution !== '' && tidy.track !== ''
  const text = ready !== null && ready.from === data ? ready.text : ''

  async function prepare(): Promise<void> {
    reset()
    const end = begin('מכין חבילה')
    try {
      const chosenBreaks = data.breaks.filter((item) => breaks.includes(breakKey(item)))
      const pack = buildCoursePack(data, { ...tidy, title: packTitle(tidy), version: 1 }, courseIds, chosenBreaks)
      const result = await encodePackText(pack)
      if (!result.ok) {
        setErrors(result.errors)
        return
      }
      savePackDetails(tidy, storage)
      setDetails(tidy)
      setReady({ text: result.text, from: data })
    } catch {
      setErrors(['הכנת החבילה נכשלה. אפשר לנסות שוב'])
    } finally {
      end()
    }
  }

  // Copying and sharing start directly from the tap: Safari refuses them after any waiting, so the text is prepared earlier.
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setNote('הועתק. עכשיו אפשר להדביק בהודעה לחבר')
    } catch {
      setNote('ההעתקה נחסמה. אפשר לסמן את הטקסט ולהעתיק ידנית')
    }
  }

  async function share(): Promise<void> {
    try {
      await navigator.share({ text })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNote('השיתוף לא נפתח. אפשר להעתיק את הטקסט')
    }
  }

  return (
    <div className={styles.body}>
      {data.isSample || data.courses.length === 0 ? (
        <p className={styles.text}>{data.isSample ? 'כרגע מוצגים נתוני דוגמה. אפשר יהיה לשתף אחרי שיהיו כאן הקורסים שלך.' : 'אין עדיין קורסים לשתף.'}</p>
      ) : (
        <>
          <p className={styles.text}>
            החבר מקבל את הקורסים, השיעורים השבועיים, המבחנים ותאריכי הסמסטר. מטלות, אירועים אישיים, קישורים והגדרות לא נכנסים לחבילה.
          </p>
          <label className={styles.packField}>
            מוסד לימודים
            <input className={styles.packInput} maxLength={MAX_TEXT_LENGTH} value={details.institution} onChange={(event) => change({ institution: event.target.value })} />
          </label>
          <label className={styles.packField}>
            מסלול
            <input className={styles.packInput} maxLength={MAX_TEXT_LENGTH} value={details.track} onChange={(event) => change({ track: event.target.value })} />
          </label>
          <div className={styles.packPair}>
            <label className={styles.packField}>
              שנה
              <select className={styles.packInput} value={details.year} onChange={(event) => change({ year: Number(event.target.value) })}>
                {YEARS.map((year) => (
                  <option key={year} value={year}>
                    {packYearLabel(year)}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.packField}>
              סמסטר
              <select className={styles.packInput} value={details.term} onChange={(event) => change({ term: event.target.value as PackTerm })}>
                {PACK_TERMS.map((term) => (
                  <option key={term} value={term}>
                    {PACK_TERM_LABELS[term]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className={styles.packLabel}>קורסים לשיתוף</p>
          <ul className={styles.icsList}>
            {courses.map((course) => (
              <li key={course.id} className={styles.icsRow}>
                <label className={styles.icsPick}>
                  <input
                    type="checkbox"
                    aria-label={course.name}
                    checked={!skipped.includes(course.id)}
                    onChange={() => {
                      setSkipped((current) => toggle(current, course.id))
                      reset()
                    }}
                  />
                  <span className={styles.icsText}>
                    <span className={styles.icsTitle}>{course.name}</span>
                    <span className={styles.icsWhen}>
                      {countsLabel(data.meetings.filter((item) => item.courseId === course.id).length, data.exams.filter((item) => item.courseId === course.id).length)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {data.breaks.length > 0 && (
            <>
              <p className={styles.packLabel}>חופשות לצרף (רק מה שמתאים לכולם)</p>
              <ul className={styles.icsList}>
                {data.breaks.map((item) => (
                  <li key={breakKey(item)} className={styles.icsRow}>
                    <label className={styles.icsPick}>
                      <input
                        type="checkbox"
                        aria-label={item.label}
                        checked={breaks.includes(breakKey(item))}
                        onChange={() => {
                          setBreaks((current) => toggle(current, breakKey(item)))
                          reset()
                        }}
                      />
                      <span className={styles.icsTitle}>{item.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className={styles.primary} disabled={!canPrepare} onClick={() => void prepare()}>
            הכנת חבילה לשיתוף
          </button>
          {errors.length > 0 && (
            <div role="alert" className={styles.error}>
              <strong>אי אפשר להכין את החבילה.</strong>
              <ul className={styles.errorList}>
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}
          {text !== '' && (
            <>
              <p role="status" className={styles.success}>
                החבילה מוכנה
              </p>
              <label className={styles.packField}>
                הטקסט לשליחה
                <textarea className={styles.textarea} dir="ltr" rows={4} readOnly value={text} onFocus={(event) => event.target.select()} />
              </label>
              <button type="button" className={styles.primary} onClick={() => void copy()}>
                העתקת הטקסט
              </button>
              {typeof navigator.share === 'function' && (
                <button type="button" className={styles.secondaryButton} onClick={() => void share()}>
                  שליחה לחבר
                </button>
              )}
              {note !== '' && (
                <p role="status" className={styles.text}>
                  {note}
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
