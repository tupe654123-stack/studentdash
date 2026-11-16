import { NavLink } from 'react-router'
import { useRouteActivity } from '../hooks/useActivity'
import { OrbBackdrop } from '../ui/OrbBackdrop/OrbBackdrop'
import { OrbDock } from '../ui/OrbDock/OrbDock'
import { PillNav } from '../ui/PillNav/PillNav'
import { AppRoutes } from './routes'
import styles from './Shell.module.css'

/** The frame around every screen: faint orb behind, settings gear, current screen, small orb and floating nav. */
export function Shell() {
  useRouteActivity()
  return (
    <div className={styles.shell}>
      <OrbBackdrop />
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
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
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
