import { useMemo, useState } from 'react'
import {
  browserEnvironment,
  changeAnnouncements,
  changeReminderHour,
  disableReminders,
  enableReminders,
  loadReminderSettings,
  type PushEnvironment,
} from '../../data/pushSync'
import { watchSavedCalendar } from '../../data/calendarSync'
import { useAppData } from '../../data/store'
import { REMINDER_DAYS_BEFORE } from '../../domain/reminders'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface ReminderCardProps {
  revealIndex: number
  /** The browser's push, permission and network. Tests pass a fake. */
  env?: PushEnvironment
}

type View = 'unavailable' | 'unsupported' | 'off' | 'on'
type Notice = 'none' | 'denied' | 'failed' | 'localOnly'

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

function initialView(env: PushEnvironment): View {
  if (!env.vapidPublicKey) return 'unavailable'
  if (!env.isSupported()) return 'unsupported'
  return loadReminderSettings(env.storage).enabled && env.permission() === 'granted' ? 'on' : 'off'
}

/** Reminders were turned on, but notifications were blocked afterwards in the phone's settings: say so instead of "active". */
function initialNotice(env: PushEnvironment, view: View): Notice {
  return view === 'off' && loadReminderSettings(env.storage).enabled ? 'denied' : 'none'
}

const NOTICES: Record<Exclude<Notice, 'none'>, string> = {
  denied: 'ההתראות נחסמו. אפשר לאשר אותן בהגדרות האייפון, תחת התראות ← UniDash.',
  failed: 'לא הצלחנו להתחבר לשרת. נסה שוב בעוד רגע.',
  localOnly: 'הכיבוי נשמר במכשיר. השרת יתנקה לבד בהמשך.',
}

/** Daily push reminder about assignments that are due soon: turn it on or off and pick the hour. */
export function ReminderCard({ revealIndex, env: providedEnv }: ReminderCardProps) {
  const { data } = useAppData()
  const env = useMemo(() => providedEnv ?? browserEnvironment(), [providedEnv])
  const [view, setView] = useState<View>(() => initialView(env))
  const [notice, setNotice] = useState<Notice>(() => initialNotice(env, initialView(env)))
  const [busy, setBusy] = useState(false)
  const [hour, setHour] = useState(() => loadReminderSettings(env.storage).hour)
  const [announcements, setAnnouncements] = useState(() => loadReminderSettings(env.storage).announcements)

  async function turnOn(): Promise<void> {
    setBusy(true)
    setNotice('none')
    const result = await enableReminders(env, data.assignments)
    setBusy(false)
    if (result === 'enabled') {
      setView('on')
      void watchSavedCalendar(env) // a connected college calendar can now send notifications too
    }
    else if (result === 'denied') setNotice('denied')
    else if (result === 'failed') setNotice('failed')
    else setView(result)
  }

  async function turnOff(): Promise<void> {
    setBusy(true)
    const { serverCleared } = await disableReminders(env)
    setBusy(false)
    setView('off')
    setNotice(serverCleared ? 'none' : 'localOnly')
  }

  async function chooseHour(value: number): Promise<void> {
    setHour(value)
    setNotice('none')
    const result = await changeReminderHour(env, value, data.assignments)
    if (result === 'failed') setNotice('failed')
  }

  async function chooseAnnouncements(wanted: boolean): Promise<void> {
    setAnnouncements(wanted)
    setNotice('none')
    const result = await changeAnnouncements(env, wanted, data.assignments)
    if (result === 'failed') setNotice('failed')
  }

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>תזכורות להגשות</h2>
      <p className={styles.text}>
        פעם ביום תקבל התראה על הגשות שקרובות, החל מ-{REMINDER_DAYS_BEFORE} ימים לפני ההגשה. שמות המטלות מוצפנים באייפון,
        והשרת לא רואה אותם.
      </p>
      {view === 'unavailable' && <p className={styles.text}>התזכורות מהאפליקציה עדיין לא פעילות.</p>}
      {view === 'unsupported' && (
        <p className={styles.text}>
          כדי לקבל התראות צריך להתקין את האפליקציה למסך הבית (שיתוף ← הוספה למסך הבית) ולפתוח אותה משם.
        </p>
      )}
      {view === 'off' && (
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void turnOn()}>
          הפעלת תזכורות
        </button>
      )}
      {view === 'on' && (
        <>
          <p className={styles.success}>תזכורות פעילות</p>
          <label className={styles.label}>
            שעת ההתראה
            <select className={styles.icsSelect} value={hour} onChange={(event) => void chooseHour(Number(event.target.value))}>
              {HOURS.map((value) => (
                <option key={value} value={value}>
                  {String(value).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </label>
          <label className={styles.checkRow}>
            <input type="checkbox" checked={announcements} onChange={(event) => void chooseAnnouncements(event.target.checked)} />
            <span>הודעות מהמפתח (עדכונים ותקלות, לעיתים רחוקות)</span>
          </label>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => void turnOff()}>
            כיבוי תזכורות
          </button>
        </>
      )}
      {notice !== 'none' && (
        <p className={styles.error} role="alert">
          {NOTICES[notice]}
        </p>
      )}
    </Reveal>
  )
}
