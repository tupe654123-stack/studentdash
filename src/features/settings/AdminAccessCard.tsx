import { useState } from 'react'
import { Link } from 'react-router'
import { clearAdminKey, loadAdminKey, saveAdminKey, verifyAdminKey } from '../../data/adminApi'
import { Reveal } from '../../ui/Reveal/Reveal'
import styles from './SettingsScreen.module.css'

interface AdminAccessCardProps {
  revealIndex: number
  /** The network. Tests pass a fake. */
  fetchImpl?: typeof fetch
  /** Where the key is kept. Tests pass a fake. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}

type Problem = 'none' | 'wrong' | 'unavailable' | 'notSaved'

const PROBLEMS: Record<Exclude<Problem, 'none'>, string> = {
  wrong: 'הקוד לא נכון',
  unavailable: 'ממשק המנהל לא זמין כרגע (לא מוגדר בשרת, אין חיבור, או יותר מדי ניסיונות).',
  notSaved: 'הקוד נכון, אבל הטלפון לא הסכים לשמור אותו.',
}

/**
 * A small closed section at the bottom of Settings. With the right admin code the admin button appears (on this device only);
 * other users never see anything but the closed section.
 */
export function AdminAccessCard({ revealIndex, fetchImpl, storage }: AdminAccessCardProps) {
  const [active, setActive] = useState(() => loadAdminKey(storage) !== undefined)
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState<Problem>('none')
  const [checking, setChecking] = useState(false)

  async function enter(): Promise<void> {
    const typed = code.trim()
    if (typed === '') return
    setChecking(true)
    setProblem('none')
    const verdict = await verifyAdminKey(typed, fetchImpl)
    setChecking(false)
    if (verdict !== 'ok') return setProblem(verdict)
    if (!saveAdminKey(typed, storage)) return setProblem('notSaved')
    setCode('')
    setActive(true)
  }

  function leave(): void {
    clearAdminKey(storage)
    setActive(false)
  }

  return (
    <Reveal as="section" index={revealIndex} className={styles.card}>
      <details>
        <summary>גישה למנהל</summary>
        {active ? (
          <>
            <p className={styles.success}>מצב מנהל פעיל</p>
            <Link to="/admin" className={styles.primary}>
              מסך מנהל
            </Link>
            <button type="button" className={styles.secondary} onClick={leave}>
              התנתקות ממנהל
            </button>
          </>
        ) : (
          <>
            <label className={styles.label}>
              קוד מנהל
              <input type="password" dir="ltr" className={styles.icsSelect} value={code} autoComplete="off" onChange={(event) => setCode(event.target.value)} />
            </label>
            <button type="button" className={styles.primary} disabled={checking} onClick={() => void enter()}>
              כניסה
            </button>
            {problem !== 'none' && (
              <p className={styles.error} role="alert">
                {PROBLEMS[problem]}
              </p>
            )}
          </>
        )}
      </details>
    </Reveal>
  )
}
