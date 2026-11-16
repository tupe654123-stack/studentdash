import { useState } from 'react'
import { unreadableFilename } from '../../data/backup'
import { clearCorruptBlob, readCorruptBlob } from '../../data/storage'
import { useAppData } from '../../data/store'
import { useNow } from '../../hooks/useNow'
import styles from './SettingsScreen.module.css'

interface StorageHealthNoticeProps {
  download: (filename: string, text: string) => void | Promise<void>
}

/**
 * Two warnings about the phone's storage:
 *  - the last change could not be saved (storage full or blocked): export a backup now;
 *  - the app found data it could not read and kept a copy: download it, or dismiss it.
 */
export function StorageHealthNotice({ download }: StorageHealthNoticeProps) {
  const { saveFailed, storage } = useAppData()
  const now = useNow()
  const [rescue, setRescue] = useState(() => readCorruptBlob(storage))

  function dismiss(): void {
    clearCorruptBlob(storage)
    setRescue(null)
  }

  return (
    <>
      {saveFailed && (
        <p role="alert" className={styles.error}>
          <strong>השמירה נכשלה. ייצא גיבוי עכשיו</strong>
          <span>השינוי נראה על המסך אבל לא נשמר בטלפון.</span>
        </p>
      )}
      {rescue !== null && (
        <section className={styles.card} aria-label="נתונים שלא נקראו">
          <h2 className={styles.heading}>נתונים שלא נקראו</h2>
          <p className={styles.text}>האפליקציה מצאה נתונים ישנים שאי אפשר לקרוא, ושמרה עותק שלהם.</p>
          <button type="button" className={styles.secondaryButton} onClick={() => void download(unreadableFilename(now), rescue)}>
            הורד את הנתונים שלא נקראו
          </button>
          <button type="button" className={styles.linkButton} onClick={dismiss}>
            הסתר
          </button>
        </section>
      )}
    </>
  )
}
