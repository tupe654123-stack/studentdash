import { useState } from 'react'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface FeedbackCardProps {
  revealIndex: number
  /** The network. Tests pass a fake. */
  fetchImpl?: typeof fetch
}

type Status = 'idle' | 'sending' | 'sent' | 'empty' | 'failed' | 'tooMany'

const MESSAGES: Record<Exclude<Status, 'idle' | 'sending'>, string> = {
  sent: 'תודה! ההודעה נשלחה',
  empty: 'נא לכתוב משהו לפני השליחה',
  failed: 'לא הצלחנו לשלוח. נסה שוב בעוד רגע.',
  tooMany: 'שלחת הרבה הודעות. נסה שוב מאוחר יותר.',
}

/** A short message to the developer. It needs no account and is stored without any device id. */
export function FeedbackCard({ revealIndex, fetchImpl = (input, init) => fetch(input, init) }: FeedbackCardProps) {
  const [message, setMessage] = useState('')
  const [sender, setSender] = useState('')
  const [status, setStatus] = useState<Status>('idle')

  async function submit(): Promise<void> {
    if (message.trim() === '') return setStatus('empty')
    setStatus('sending')
    try {
      const response = await fetchImpl('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim(), sender: sender.trim() }),
      })
      if (response.status === 429) return setStatus('tooMany')
      if (!response.ok) return setStatus('failed')
      setMessage('')
      setStatus('sent')
    } catch {
      setStatus('failed') // no network: the text stays in the box
    }
  }

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <h2 className={styles.heading}>משוב על האפליקציה</h2>
      <p className={styles.text}>מה עובד? מה מפריע? מה חסר? ההודעה מגיעה ישירות למפתח. שם אפשר להוסיף, אבל לא חובה.</p>
      <label className={styles.label}>
        ההודעה
        <textarea className={styles.textarea} value={message} maxLength={500} rows={4} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <label className={styles.label}>
        השם שלך (לא חובה)
        <input className={styles.icsSelect} value={sender} maxLength={40} onChange={(event) => setSender(event.target.value)} />
      </label>
      <button type="button" className={styles.primary} disabled={status === 'sending'} onClick={() => void submit()}>
        שליחת משוב
      </button>
      {status !== 'idle' && status !== 'sending' && (
        <p className={status === 'sent' ? styles.success : styles.error} role={status === 'sent' ? 'status' : 'alert'}>
          {MESSAGES[status]}
        </p>
      )}
    </Reveal>
  )
}
