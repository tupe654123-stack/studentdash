import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import {
  adminRequest,
  clearAdminKey,
  loadAdminKey,
  type AdminAnnouncement,
  type AdminDevice,
  type AdminFeedback,
  type AdminResponse,
  type AdminStats,
} from '../../data/adminApi'
import { loadReminderSettings } from '../../data/pushSync'
import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX } from '../../domain/reminders'
import { useNow } from '../../hooks/useNow'
import { Reveal } from '../../ui/Reveal/Reveal'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from '../settings/SettingsScreen.module.css'
import admin from './AdminScreen.module.css'

interface AdminScreenProps {
  /** The network. Tests pass a fake. */
  fetchImpl?: typeof fetch
  /** Where the admin key and this device's id are kept. Tests pass a fake. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}

const STALE_CRON_MS = 5 * 60_000

/** "לפני דקה", "לפני 3 שעות"... */
function ago(timestamp: number, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - timestamp) / 1000))
  if (seconds < 60) return 'עכשיו'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes === 1 ? 'לפני דקה' : `לפני ${minutes} דקות`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours === 1 ? 'לפני שעה' : `לפני ${hours} שעות`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'אתמול' : `לפני ${days} ימים`
}

/** The owner's screen: system state, masked device list, test notification, announcements and feedback from friends. */
export function AdminScreen({ fetchImpl, storage }: AdminScreenProps) {
  const now = useNow()
  const keyStorage = storage ?? window.localStorage
  const [key, setKey] = useState(() => loadAdminKey(keyStorage))
  const [stats, setStats] = useState<AdminStats>()
  const [devices, setDevices] = useState<AdminDevice[]>([])
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([])
  const [feedback, setFeedback] = useState<AdminFeedback[]>([])
  const [message, setMessage] = useState('')
  const [removing, setRemoving] = useState<string>()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [confirmingSend, setConfirmingSend] = useState(false)
  const ownRef = loadReminderSettings(keyStorage).deviceId.slice(0, 8)

  /** One admin request. A refused key is forgotten and sends the user back to settings. */
  const call = useCallback(
    async <T,>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<AdminResponse<T>> => {
      if (!key) return { ok: false, status: 0 }
      const result = await adminRequest<T>(key, method, path, body, fetchImpl)
      if (result.status === 401) {
        clearAdminKey(keyStorage)
        setKey(undefined)
      }
      return result
    },
    [key, fetchImpl, keyStorage],
  )

  const load = useCallback(async () => {
    const [statsResult, devicesResult, announcementsResult, feedbackResult] = await Promise.all([
      call<AdminStats>('GET', '/stats'),
      call<AdminDevice[]>('GET', '/devices'),
      call<AdminAnnouncement[]>('GET', '/announcements'),
      call<AdminFeedback[]>('GET', '/feedback'),
    ])
    if (statsResult.data) setStats(statsResult.data)
    if (devicesResult.data) setDevices(devicesResult.data)
    if (announcementsResult.data) setAnnouncements(announcementsResult.data)
    if (feedbackResult.data) setFeedback(feedbackResult.data)
  }, [call])

  useEffect(() => {
    // Loading the data when the screen opens is a sync with the server, which is what an effect is for.
    // oxlint-disable-next-line react/set-state-in-effect
    if (key) void load()
  }, [key, load])

  if (!key) return <Navigate to="/settings" replace />

  async function testDevice(ref: string): Promise<void> {
    const result = await call<{ result: string }>('POST', `/devices/${ref}/test`)
    if (!result.ok) return setMessage('הפעולה נכשלה')
    if (result.data?.result === 'ok') return setMessage('נשלחה התראת ניסיון')
    if (result.data?.result === 'gone') {
      setMessage('המכשיר לא קיים יותר והוסר')
      return void load()
    }
    setMessage('השליחה נכשלה זמנית, נסה שוב')
  }

  async function removeDevice(ref: string): Promise<void> {
    if (removing !== ref) return setRemoving(ref)
    setRemoving(undefined)
    const result = await call('DELETE', `/devices/${ref}`)
    setMessage(result.ok ? 'המכשיר הוסר' : 'הפעולה נכשלה')
    if (result.ok) void load()
  }

  function askToSend(): void {
    if (title.trim() === '' || text.trim() === '') return setMessage('נא למלא כותרת וטקסט')
    setMessage('')
    setConfirmingSend(true)
  }

  async function send(): Promise<void> {
    setConfirmingSend(false)
    const result = await call('POST', '/announce', { title: title.trim(), body: text.trim() })
    if (result.ok) {
      setTitle('')
      setText('')
      setMessage('ההודעה נשמרה ותישלח בדקות הקרובות')
      return void load()
    }
    setMessage(result.status === 429 ? 'אפשר לשלוח רק הודעה אחת בשעה' : 'השליחה נכשלה')
  }

  async function deleteFeedback(id: number): Promise<void> {
    const result = await call('DELETE', `/feedback/${id}`)
    if (result.ok) setFeedback((current) => current.filter((item) => item.id !== id))
    else setMessage('הפעולה נכשלה')
  }

  function leave(): void {
    clearAdminKey(keyStorage)
    setKey(undefined)
  }

  const cronAge = stats?.cronLastRunAt == null ? undefined : now.getTime() - stats.cronLastRunAt

  return (
    <div className={styles.screen}>
      <ScreenHeader kicker="מנהל" title="מסך מנהל" />
      <Sheet top={232} revealIndex={3}>
        {message !== '' && (
          <p className={styles.success} role="status">
            {message}
          </p>
        )}

        <Reveal as="section" index={4} className={styles.card}>
          <h2 className={styles.heading}>מצב המערכת</h2>
          {stats ? (
            <>
              <dl className={admin.stats}>
                <div>
                  <dt>מכשירים</dt>
                  <dd>{`${stats.devices} מתוך ${stats.capacity}`}</dd>
                </div>
                <div>
                  <dt>אישרו הודעות</dt>
                  <dd>{stats.announcementOptIns}</dd>
                </div>
                <div>
                  <dt>תזכורות פעילות</dt>
                  <dd>{stats.reminders}</dd>
                </div>
                <div>
                  <dt>הודעות משוב</dt>
                  <dd>{stats.feedback}</dd>
                </div>
              </dl>
              {stats.cronLastRunAt === null && <p className={styles.error}>התזמון עדיין לא דיווח</p>}
              {cronAge !== undefined && cronAge <= STALE_CRON_MS && <p className={styles.text}>{`התזמון רץ ${ago(stats.cronLastRunAt as number, now)}`}</p>}
              {cronAge !== undefined && cronAge > STALE_CRON_MS && (
                <p className={styles.error}>{`התזמון לא דיווח זמן רב (${ago(stats.cronLastRunAt as number, now)})`}</p>
              )}
            </>
          ) : (
            <p className={styles.text}>טוען…</p>
          )}
          <button type="button" className={styles.secondary} onClick={() => void load()}>
            רענון
          </button>
        </Reveal>

        <Reveal as="section" index={5} className={styles.card}>
          <h2 className={styles.heading}>מכשירים</h2>
          {devices.length === 0 ? (
            <p className={styles.text}>אין מכשירים רשומים.</p>
          ) : (
            <ul className={admin.list}>
              {devices.map((device) => (
                <li key={device.ref} className={admin.row}>
                  {device.ref === ownRef && <span className={admin.badge}>המכשיר הזה</span>}
                  <span className={admin.meta} dir="ltr">
                    {`${device.ref} · ${device.timeZone} · ${String(device.hour).padStart(2, '0')}:00`}
                  </span>
                  <span className={admin.meta}>
                    {`הודעות: ${device.announcements ? 'כן' : 'לא'} · סונכרן ${ago(device.updatedAt, now)} · תזכורות: ${device.reminders}`}
                  </span>
                  <div className={admin.actions}>
                    <button type="button" className={styles.secondary} onClick={() => void testDevice(device.ref)}>
                      התראת ניסיון
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => void removeDevice(device.ref)}>
                      {removing === device.ref ? 'בטוח? הסר' : 'הסרה'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Reveal>

        <Reveal as="section" index={6} className={styles.card}>
          <h2 className={styles.heading}>שליחת הודעה</h2>
          <p className={styles.text}>נשלחת רק למי שהפעיל "הודעות מהמפתח". אפשר לשלוח הודעה אחת בשעה.</p>
          <label className={styles.label}>
            כותרת
            <input className={styles.icsSelect} value={title} maxLength={ANNOUNCEMENT_TITLE_MAX} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className={styles.label}>
            הטקסט
            <textarea className={styles.textarea} value={text} maxLength={ANNOUNCEMENT_BODY_MAX} rows={3} onChange={(event) => setText(event.target.value)} />
          </label>
          {confirmingSend ? (
            <div className={admin.confirm}>
              <p>{`לשלוח ל-${stats?.announcementOptIns ?? 0} מכשירים?`}</p>
              <div className={admin.actions}>
                <button type="button" className={styles.primary} onClick={() => void send()}>
                  כן, שלח
                </button>
                <button type="button" className={styles.secondary} onClick={() => setConfirmingSend(false)}>
                  ביטול
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className={styles.primary} onClick={askToSend}>
              שליחה למי שאישר
            </button>
          )}
          {announcements.length > 0 && (
            <ul className={admin.list} aria-label="הודעות שנשלחו">
              {announcements.map((item) => (
                <li key={item.id} className={admin.row}>
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                  <span className={admin.meta}>{ago(item.createdAt, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </Reveal>

        <Reveal as="section" index={7} className={styles.card}>
          <h2 className={styles.heading}>משוב מהחברים</h2>
          {feedback.length === 0 ? (
            <p className={styles.text}>אין משוב חדש.</p>
          ) : (
            <ul className={admin.list}>
              {feedback.map((item) => (
                <li key={item.id} className={admin.row}>
                  <p>{item.message}</p>
                  <span className={admin.meta}>{`${item.sender === '' ? 'בלי שם' : item.sender} · ${ago(item.createdAt, now)}`}</span>
                  <div className={admin.actions}>
                    <button type="button" className={styles.secondary} onClick={() => void deleteFeedback(item.id)}>
                      מחיקה
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Reveal>

        <Reveal as="section" index={8} className={styles.card}>
          <button type="button" className={styles.secondary} onClick={leave}>
            התנתקות ממנהל
          </button>
        </Reveal>
      </Sheet>
    </div>
  )
}
