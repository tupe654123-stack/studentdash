import { useEffect, useState, type ReactNode } from 'react'
import { loadAdminKey } from '../../data/adminApi'
import { backupFilename, exportJson, requestPersistence, shareOrDownload } from '../../data/backup'
import { isStale, loadCalendar } from '../../data/calendarSync'
import { browserEnvironment, loadReminderSettings } from '../../data/pushSync'
import { useAppData } from '../../data/store'
import { REMINDER_DAYS_BEFORE } from '../../domain/reminders'
import { useActivity } from '../../hooks/useActivity'
import { useNow } from '../../hooks/useNow'
import { BackLink, CalmPage, CalmRow, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { Dialog } from '../../ui/Dialog/Dialog'
import { Reveal } from '../../ui/Reveal/Reveal'
import { AdminAccessCard } from './AdminAccessCard'
import { AppearanceGroup } from './AppearanceGroup'
import { CalendarCard } from './CalendarCard'
import { CollegeSyncCard } from './CollegeSyncCard'
import { FeedbackCard } from './FeedbackCard'
import { IcsImportCard } from './IcsImportCard'
import { ImportCard } from './ImportCard'
import { PackExportCard } from './PackExportCard'
import { PackImportCard } from './PackImportCard'
import { ReminderCard } from './ReminderCard'
import { ScreenInfoCard } from './ScreenInfoCard'
import styles from './SettingsScreen.module.css'
import { StorageHealthNotice } from './StorageHealthNotice'

type Download = (filename: string, text: string) => void | Promise<void>

interface SettingsScreenProps {
  /** How a backup file is handed to the user (share sheet or download). Tests pass a spy. */
  download?: Download
  /** Asks the browser to protect our storage. Tests pass a spy. */
  persist?: () => Promise<boolean>
}

/** One subject: its name, a quiet surface with its rows, and a short note below when it needs one. */
function Group({ title, note, index, children }: { title: string; note?: ReactNode; index: number; children: ReactNode }) {
  return (
    <Reveal as="section" index={index} className={styles.subject}>
      <h2 className={styles.subjectName}>{title}</h2>
      {children}
      {note && <p className={styles.note}>{note}</p>}
    </Reveal>
  )
}

/** What each row opens, in a window of its own. */
const WINDOWS = {
  calendar: { title: 'יומן המכללה', render: () => <CollegeSyncCard /> },
  reminders: { title: 'תזכורות להגשות', render: () => <ReminderCard /> },
  packExport: { title: 'שיתוף קורסים עם חברים', render: () => <PackExportCard /> },
  packImport: { title: 'קבלת קורסים מחבר', render: () => <PackImportCard /> },
  icsExport: { title: 'ייצוא ליומן', render: (download: Download) => <CalendarCard download={download} /> },
  icsImport: { title: 'טעינה מקובץ יומן', render: () => <IcsImportCard /> },
  import: { title: 'ייבוא נתונים', render: () => <ImportCard /> },
  feedback: { title: 'משוב על האפליקציה', render: () => <FeedbackCard /> },
  screenInfo: { title: 'מידע על המסך', render: () => <ScreenInfoCard /> },
  admin: { title: 'גישה למנהל', render: () => <AdminAccessCard /> },
}

type WindowId = keyof typeof WINDOWS

/** All settings on one screen, in groups. A row opens its own window, so the screen itself stays short. */
export function SettingsScreen({ download = shareOrDownload, persist = requestPersistence }: SettingsScreenProps) {
  const { data } = useAppData()
  const now = useNow()
  const { begin } = useActivity()
  const [open, setOpen] = useState<WindowId | null>(null)

  useEffect(() => {
    void persist()
  }, [persist])

  // Read on every render: closing a window shows what was just changed in it.
  const env = browserEnvironment()
  const calendar = loadCalendar(env)
  const calendarStatus = !calendar ? 'לא מחובר' : isStale(calendar, env.now()) ? 'לא מתעדכן' : 'מחובר'
  const reminding = loadReminderSettings(env.storage).enabled && env.permission() === 'granted'

  async function exportBackup(): Promise<void> {
    const end = begin('מכין גיבוי')
    try {
      await download(backupFilename(now), exportJson(data))
    } finally {
      end()
    }
  }

  const row = (id: WindowId, status?: string) => <CalmRow title={WINDOWS[id].title} end={status} arrow onPress={() => setOpen(id)} />

  return (
    <CalmPage>
      <BackLink to="/">היום</BackLink>
      <CalmTitle>הגדרות</CalmTitle>
      <StorageHealthNotice download={download} />

      <Group title="סנכרון ותזכורות" index={1} note={`התראה פעם ביום, החל מ-${REMINDER_DAYS_BEFORE} ימים לפני ההגשה.`}>
        <ul className={styles.group}>
          {row('calendar', calendarStatus)}
          {row('reminders', reminding ? 'פעילות' : 'כבויות')}
        </ul>
      </Group>

      <Group title="מראה" index={2} note="השמיים משתנים לפי השעה, ולילה נשאר כהה תמיד. תנועה רגועה או כבויה חוסכת סוללה.">
        <AppearanceGroup />
      </Group>

      <Group title="קורסים עם חברים" index={3}>
        <ul className={styles.group}>
          {row('packExport')}
          {row('packImport')}
        </ul>
      </Group>

      <Group title="קובצי יומן" index={4}>
        <ul className={styles.group}>
          {row('icsExport')}
          {row('icsImport')}
        </ul>
      </Group>

      <Group
        title="הנתונים שלי"
        index={5}
        note={
          <>
            <span>מצב הנתונים: {data.isSample ? 'נתוני דוגמה' : 'נתונים אישיים'}</span>. הם נשמרים רק בטלפון הזה, ו-Safari עלול למחוק אותם. כדאי לשמור
            גיבוי מדי פעם.
          </>
        }
      >
        <ul className={styles.group}>
          <CalmRow title="ייצוא גיבוי" onPress={() => void exportBackup()} />
          {row('import')}
        </ul>
      </Group>

      <Group title="עזרה" index={6}>
        <ul className={styles.group}>
          {row('feedback')}
          {row('screenInfo')}
          {row('admin', loadAdminKey() === undefined ? undefined : 'פעיל')}
        </ul>
      </Group>

      {open && (
        <Dialog title={WINDOWS[open].title} onClose={() => setOpen(null)}>
          {WINDOWS[open].render(download)}
          <button type="button" className={styles.linkButton} onClick={() => setOpen(null)}>
            סגירה
          </button>
        </Dialog>
      )}
    </CalmPage>
  )
}
