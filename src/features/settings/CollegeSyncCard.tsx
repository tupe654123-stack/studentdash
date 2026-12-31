import { useMemo, useState } from 'react'
import { disconnectCalendar, loadCalendar, localMinute, readCalendar, saveCalendar, watchSavedCalendar, type CalendarReading } from '../../data/calendarSync'
import { browserEnvironment, enableReminders, loadReminderSettings, type PushEnvironment } from '../../data/pushSync'
import { useAppData } from '../../data/store'
import { normalizeCalendarLink } from '../../domain/calendarLink'
import { applyCollegeCalendar } from '../../domain/collegeClasses'
import { useActivity } from '../../hooks/useActivity'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface CollegeSyncCardProps {
  revealIndex: number
  /** The network, storage and clock. Tests pass a fake. */
  env?: PushEnvironment
}

const PROBLEMS: Record<Extract<CalendarReading, { ok: false }>['reason'], string> = {
  offline: 'אין חיבור לשרת. נסה שוב בעוד רגע.',
  unreachable: 'אתר המכללה לא ענה. המטלות שכבר באפליקציה נשארו. נסה שוב מאוחר יותר.',
  notCalendar: 'הקישור לא פתח יומן. העתק אותו שוב מעמוד "יומן ומערכת שעות".',
}

const WATCH_TEXT = {
  watching: 'תגיע התראה כשתיכנס מטלה חדשה.',
  off: 'נשאר רק להפעיל התראות.',
  failed: 'המטלות מתעדכנות בפתיחת האפליקציה. ההתראות על מטלות חדשות עדיין לא פעילות.',
}

const NOTIFICATION_PROBLEMS = {
  denied: 'ההתראות חסומות. אפשר לאשר אותן בהגדרות האייפון, תחת התראות ← UniDash.',
  unsupported: 'כדי לקבל התראות, הוסף את האפליקציה למסך הבית ופתח אותה משם.',
  unavailable: 'ההתראות עדיין לא פעילות באפליקציה.',
  failed: 'לא הצלחנו להתחבר לשרת. נסה שוב בעוד רגע.',
}

const clock = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Connects the college's calendar by its link: assignments and their deadlines then arrive by themselves. */
export function CollegeSyncCard({ revealIndex, env: providedEnv }: CollegeSyncCardProps) {
  const { data, dispatch } = useAppData()
  const { begin } = useActivity()
  const env = useMemo(() => providedEnv ?? browserEnvironment(), [providedEnv])
  const [calendar, setCalendar] = useState(() => loadCalendar(env))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [notified, setNotified] = useState(() => loadReminderSettings(env.storage).enabled && env.permission() === 'granted')

  async function sync(link: string): Promise<void> {
    setBusy(true)
    setError('')
    setDone('')
    const end = begin('מסנכרן עם יומן המכללה')
    try {
      const reading = await readCalendar(env, link)
      if (!reading.ok) {
        setError(PROBLEMS[reading.reason])
        return
      }
      const next = { link, syncedAt: env.now() }
      if (!saveCalendar(env, next)) {
        setError('הטלפון לא הצליח לשמור את הקישור.')
        return
      }
      const now = localMinute(env.now())
      const { added, updated, classes, exams } = applyCollegeCalendar(data, reading.found, now)
      dispatch({ type: 'syncCalendar', found: reading.found, now })
      setCalendar(next)
      setText('')
      const summary = `${reading.found.assignments.length === 0 ? 'אין ביומן מטלות כרגע.' : `נוספו ${added} מטלות, עודכנו ${updated}.`} ${classes === 0 ? 'לא נמצאו בו שיעורים קרובים.' : `נקראו ${classes} שיעורים קרובים.`}${exams === 0 ? '' : ` מבחנים שנוספו או עודכנו: ${exams}.`}`
      setDone(`${summary} ${WATCH_TEXT[await watchSavedCalendar(env)]}`)
    } finally {
      end()
      setBusy(false)
    }
  }

  function connect(): void {
    const link = normalizeCalendarLink(text)
    if (link) void sync(link)
    else setError('זה לא נראה כמו קישור יומן מאתר המכללה.')
  }

  async function turnOnNotifications(): Promise<void> {
    setBusy(true)
    setError('')
    setDone('')
    const result = await enableReminders(env, data.assignments)
    if (result === 'enabled') {
      setNotified(true)
      setDone(WATCH_TEXT[await watchSavedCalendar(env)])
    } else setError(NOTIFICATION_PROBLEMS[result])
    setBusy(false)
  }

  async function disconnect(): Promise<void> {
    setBusy(true)
    setError('')
    setDone('')
    const removed = await disconnectCalendar(env)
    setBusy(false)
    if (!removed) {
      setError('הניתוק לא הושלם כי אין חיבור לשרת. נסה שוב.')
      return
    }
    setCalendar(undefined)
    setDone('היומן נותק והקישור נמחק. המטלות, המבחנים וזמני השיעורים נשארו באפליקציה, אבל לא יתעדכנו יותר.')
  }

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>סנכרון עם יומן המכללה</h2>
      {calendar ? (
        <>
          <p className={styles.text}>
            היומן מחובר. מטלות, מועדי הגשה, מבחנים וזמני שיעורים מתעדכנים לבד. מה שסימנת כבוצע נשאר רק אצלך.
            {calendar.syncedAt > 0 && ` עודכן לאחרונה: ${clock.format(calendar.syncedAt)}.`}
          </p>
          {!notified && (
            <button type="button" className={styles.primary} disabled={busy} onClick={() => void turnOnNotifications()}>
              הפעלת התראות על מטלות חדשות
            </button>
          )}
          <button type="button" className={notified ? styles.primary : styles.secondary} disabled={busy} onClick={() => void sync(calendar.link)}>
            סנכרון עכשיו
          </button>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => void disconnect()}>
            ניתוק ומחיקת הקישור
          </button>
        </>
      ) : (
        <>
          <p className={styles.text}>
            פעם אחת בלבד: באתר המכללה פתח מערכת שעות ← יומן ומערכת שעות ← הנחיות לביצוע סינכרון ליומן של גוגל, לחץ על "העתק" בשלב 1,
            והדבק כאן.
          </p>
          <p className={styles.text}>
            הקישור פותח את היומן שלך בלי סיסמה, אז אל תשלח אותו לאף אחד. אם התזכורות פעילות, הוא נשמר גם בשרת, מוצפן, כדי לבדוק
            אם נכנסה מטלה חדשה.
          </p>
          <label className={styles.label}>
            קישור היומן
            <input
              type="url"
              dir="ltr"
              placeholder="https://"
              className={styles.icsSelect}
              value={text}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <button type="button" className={styles.primary} disabled={busy || text.trim() === ''} onClick={connect}>
            חיבור היומן
          </button>
        </>
      )}
      {error !== '' && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {done !== '' && (
        <p role="status" className={styles.success}>
          {done}
        </p>
      )}
    </Reveal>
  )
}
