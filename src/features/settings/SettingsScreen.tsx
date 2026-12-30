import { useEffect } from 'react'
import { requestPersistence, shareOrDownload } from '../../data/backup'
import { useAppData } from '../../data/store'
import { Reveal } from '../../ui/Reveal/Reveal'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import { AdminAccessCard } from './AdminAccessCard'
import { AppearanceCards } from './AppearanceCards'
import { BackupCard } from './BackupCard'
import { CalendarCard } from './CalendarCard'
import { CollegeSyncCard } from './CollegeSyncCard'
import { IcsImportCard } from './IcsImportCard'
import { FeedbackCard } from './FeedbackCard'
import { ImportCard } from './ImportCard'
import { PackExportCard } from './PackExportCard'
import { PackImportCard } from './PackImportCard'
import { ReminderCard } from './ReminderCard'
import { ScreenInfoCard } from './ScreenInfoCard'
import styles from './SettingsScreen.module.css'
import { StorageHealthNotice } from './StorageHealthNotice'

interface SettingsScreenProps {
  /** How a backup file is handed to the user (share sheet or download). Tests pass a spy. */
  download?: (filename: string, text: string) => void | Promise<void>
  /** Asks the browser to protect our storage. Tests pass a spy. */
  persist?: () => Promise<boolean>
}

/** Look and motion settings, data status, backup export and import. */
export function SettingsScreen({ download = shareOrDownload, persist = requestPersistence }: SettingsScreenProps) {
  const { data } = useAppData()

  useEffect(() => {
    void persist()
  }, [persist])

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="האפליקציה" title="הגדרות" />
      <Sheet top={232} revealIndex={3}>
        <StorageHealthNotice download={download} />
        <AppearanceCards revealFrom={4} />
        <Reveal as="section" index={7} className={styles.card}>
          <h2 className={styles.heading}>מצב הנתונים</h2>
          <p className={styles.text}>מצב הנתונים: {data.isSample ? 'נתוני דוגמה' : 'נתונים אישיים'}</p>
        </Reveal>
        <PackExportCard revealIndex={8} />
        <PackImportCard revealIndex={9} />
        <CalendarCard download={download} revealIndex={10} />
        <BackupCard download={download} revealIndex={11} />
        <ImportCard revealIndex={12} />
        <ReminderCard revealIndex={13} />
        <CollegeSyncCard revealIndex={14} />
        <IcsImportCard revealIndex={15} />
        <FeedbackCard revealIndex={16} />
        <ScreenInfoCard revealIndex={17} />
        <AdminAccessCard revealIndex={18} />
      </Sheet>
    </div>
  )
}
