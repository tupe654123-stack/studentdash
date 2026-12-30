import { useEffect, useState } from 'react'
import { useActivity } from '../../hooks/useActivity'
import { ThinkingOrb } from '../orb/ThinkingOrb'
import { ORB_TIMING } from '../orb/orbTiming'
import styles from './OrbDock.module.css'

/**
 * The small orb centred exactly above the navigation. It turns busy while the app works, and a short
 * status text appears above it only if the work takes longer than a moment.
 * `quiet` (calm screens) leaves only the status text, without the orb.
 */
export function OrbDock({ quiet = false }: { quiet?: boolean }) {
  const { working, label } = useActivity()
  const [longEnough, setLongEnough] = useState(false)

  useEffect(() => {
    if (!working) return
    const timer = window.setTimeout(() => setLongEnough(true), ORB_TIMING.statusAfterMs)
    return () => {
      window.clearTimeout(timer)
      setLongEnough(false)
    }
  }, [working])

  const showStatus = working && longEnough

  return (
    <div className={styles.dock} data-working={working}>
      <div className={styles.orb}>
        {!quiet && (
          <>
            <span className={styles.beam} aria-hidden="true" />
            <ThinkingOrb variant="dock" reactive />
          </>
        )}
        <p className={styles.status} role="status" aria-live="polite">
          {showStatus ? label : ''}
        </p>
      </div>
    </div>
  )
}
