import { NavLink } from 'react-router'
import { useRouteActivity } from '../hooks/useActivity'
import { OrbBackdrop } from '../ui/OrbBackdrop/OrbBackdrop'
import { OrbDock } from '../ui/OrbDock/OrbDock'
import { PillNav } from '../ui/PillNav/PillNav'
import { SaveFailedBanner } from '../ui/SaveFailedBanner/SaveFailedBanner'
import { AppRoutes } from './routes'
import styles from './Shell.module.css'

/** The frame around every screen: faint orb behind, settings gear, current screen, small orb and floating nav. */
export function Shell() {
  useRouteActivity()
  return (
    <div className={styles.shell}>
      <OrbBackdrop />
      <SaveFailedBanner />
      <NavLink to="/settings" className={styles.gear} aria-label="הגדרות">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </NavLink>
      <main className={styles.main}>
        <AppRoutes />
      </main>
      <OrbDock />
      <PillNav />
    </div>
  )
}
