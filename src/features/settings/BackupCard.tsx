import { backupFilename, exportJson } from '../../data/backup'
import { useAppData } from '../../data/store'
import { useActivity } from '../../hooks/useActivity'
import { useNow } from '../../hooks/useNow'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface BackupCardProps {
  download: (filename: string, text: string) => void | Promise<void>
  revealIndex: number
}

/** Export: the only real safety net, because Safari can erase a website's storage. */
export function BackupCard({ download, revealIndex }: BackupCardProps) {
  const { data } = useAppData()
  const now = useNow()
  const { begin } = useActivity()

  async function exportBackup(): Promise<void> {
    const end = begin('מכין גיבוי')
    try {
      await download(backupFilename(now), exportJson(data))
    } finally {
      end()
    }
  }

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>גיבוי</h2>
      <p className={styles.text}>הנתונים נשמרים רק בטלפון הזה, ו-Safari עלול למחוק אותם. שמור קובץ גיבוי מדי פעם.</p>
      <button type="button" className={styles.primary} onClick={() => void exportBackup()}>
        ייצוא גיבוי
      </button>
    </Reveal>
  )
}
