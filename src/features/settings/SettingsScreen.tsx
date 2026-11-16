import { useEffect, useState, type ChangeEvent } from 'react'
import { backupFilename, exportJson, requestPersistence, triggerDownload } from '../../data/backup'
import { useAppData } from '../../data/store'
import { parseAppData } from '../../data/validate'
import { useNow } from '../../hooks/useNow'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from './SettingsScreen.module.css'

/** Anything bigger than this is refused before parsing, so a wrong file cannot freeze the phone. */
const MAX_IMPORT_CHARS = 1_000_000
const MAX_ERRORS_SHOWN = 5

interface SettingsScreenProps {
  /** How a backup file is handed to the user. Tests pass a spy. */
  download?: (filename: string, text: string) => void
  /** Asks the browser to protect our storage. Tests pass a spy. */
  persist?: () => Promise<boolean>
}

/** Data status, backup export and import (from a file or pasted text). */
export function SettingsScreen({ download = triggerDownload, persist = requestPersistence }: SettingsScreenProps) {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const [pasted, setPasted] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    void persist()
  }, [persist])

  function importText(text: string): void {
    setLoaded(false)
    if (text.length > MAX_IMPORT_CHARS) {
      setErrors(['הקלט גדול מדי (מעל מיליון תווים)'])
      return
    }
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      setErrors(['הטקסט אינו JSON תקין'])
      return
    }
    const result = parseAppData(json)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    dispatch({ type: 'replaceAll', data: result.data })
    setErrors([])
    setPasted('')
    setLoaded(true)
  }

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    if (file.size > MAX_IMPORT_CHARS * 3) {
      setErrors(['הקובץ גדול מדי'])
    } else {
      importText(await file.text())
    }
    input.value = ''
  }

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="האפליקציה" title="הגדרות" />
      <Sheet top={232}>
        <section className={styles.card}>
          <h2 className={styles.heading}>מצב הנתונים</h2>
          <p className={styles.text}>מצב הנתונים: {data.isSample ? 'נתוני דוגמה' : 'נתונים אישיים'}</p>
        </section>

        <section className={styles.card}>
          <h2 className={styles.heading}>גיבוי</h2>
          <p className={styles.text}>
            הנתונים נשמרים רק בטלפון הזה, ו-Safari עלול למחוק אותם. שמור קובץ גיבוי מדי פעם.
          </p>
          <button type="button" className={styles.primary} onClick={() => download(backupFilename(now), exportJson(data))}>
            ייצוא גיבוי
          </button>
        </section>

        <section className={styles.card}>
          <h2 className={styles.heading}>ייבוא נתונים</h2>
          <p className={styles.text}>טען את הלוח האמיתי שלך מקובץ JSON (seed.json או גיבוי).</p>
          <label className={styles.secondary}>
            בחירת קובץ גיבוי
            <input
              type="file"
              accept="application/json,.json"
              className={styles.fileInput}
              onChange={(event) => void onFileChosen(event)}
            />
          </label>
          <label htmlFor="import-text" className={styles.label}>
            הדבקת נתונים
          </label>
          <textarea
            id="import-text"
            className={styles.textarea}
            dir="ltr"
            rows={5}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
          />
          <button type="button" className={styles.primary} disabled={pasted.trim() === ''} onClick={() => importText(pasted)}>
            טען נתונים
          </button>
          {loaded && (
            <p role="status" className={styles.success}>
              הנתונים נטענו
            </p>
          )}
          {errors.length > 0 && (
            <div role="alert" className={styles.error}>
              <strong>לא ניתן לטעון את הנתונים. שום דבר לא השתנה.</strong>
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
        </section>
      </Sheet>
    </div>
  )
}
