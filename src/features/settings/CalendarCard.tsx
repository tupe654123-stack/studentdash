import { buildCalendarIcs } from '../../domain/calendar'
import { calendarFilename } from '../../data/backup'
import { useAppData } from '../../data/store'
import { useActivity } from '../../hooks/useActivity'
import { useNow } from '../../hooks/useNow'
import styles from './SettingsScreen.module.css'

interface CalendarCardProps {
  download: (filename: string, text: string) => void | Promise<void>
}

/** Exports classes (weekly), exams and open assignments as a calendar file the iPhone Calendar app opens. */
export function CalendarCard({ download }: CalendarCardProps) {
  const { data } = useAppData()
  const now = useNow()
  const { begin } = useActivity()

  async function exportCalendar(): Promise<void> {
    const end = begin('מכין קובץ יומן')
    try {
      await download(calendarFilename(now), buildCalendarIcs(data, now))
    } finally {
      end()
    }
  }

  return (
    <div className={styles.body}>
      <p className={styles.text}>
        ייצוא השיעורים, המבחנים וההגשות הפתוחות. הקובץ נפתח באפליקציית היומן של האייפון, ושם בוחרים לאיזה יומן להוסיף:
        iCloud, Google ועוד.
      </p>
      {data.isSample && (
        <p className={styles.text} data-sample-note>
          זה ייצא נתוני דוגמה. טען קודם את הלוח האמיתי.
        </p>
      )}
      <button type="button" className={styles.primary} onClick={() => void exportCalendar()}>
        ייצוא ליומן
      </button>
    </div>
  )
}
