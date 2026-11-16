import { useState, type ChangeEvent } from 'react'
import { useAppData } from '../../data/store'
import { parseAppData } from '../../data/validate'
import { useActivity } from '../../hooks/useActivity'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

/** Anything bigger than this is refused before parsing, so a wrong file cannot freeze the phone. */
const MAX_IMPORT_CHARS = 1_000_000
const MAX_ERRORS_SHOWN = 5

/** Import from a file or pasted text. Nothing changes unless the whole input is valid. */
export function ImportCard({ revealIndex }: { revealIndex: number }) {
  const { data, dispatch, saveFailed } = useAppData()
  const { begin } = useActivity()
  const [pasted, setPasted] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  function importText(text: string): void {
    const end = begin('טוען נתונים')
    try {
      applyImport(text)
    } finally {
      end()
    }
  }

  function applyImport(text: string): void {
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
    // A seed or an old backup has no look settings: keep the ones the user chose. A new backup restores its own.
    const hasPreferences = typeof json === 'object' && json !== null && 'preferences' in json
    dispatch({ type: 'replaceAll', data: hasPreferences ? result.data : { ...result.data, preferences: data.preferences } })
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
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>ייבוא נתונים</h2>
      <p className={styles.text}>טען את הלוח האמיתי שלך מקובץ JSON (seed.json או גיבוי).</p>
      <label className={styles.secondary}>
        בחירת קובץ גיבוי
        <input type="file" accept="application/json,.json" className={styles.fileInput} onChange={(event) => void onFileChosen(event)} />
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
      {loaded && !saveFailed && (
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
    </Reveal>
  )
}
