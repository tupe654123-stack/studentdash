import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useRouteActivity } from '../hooks/useActivity'
import { useCalendarSync } from '../hooks/useCalendarSync'
import { useReminderSync } from '../hooks/useReminderSync'
import { useWideLayout } from '../hooks/useLayout'
import { Backdrop } from '../ui/Backdrop/Backdrop'
import { OrbBackdrop } from '../ui/OrbBackdrop/OrbBackdrop'
import { OrbDock } from '../ui/OrbDock/OrbDock'
import { fireTap } from '../ui/orb/pourBus'
import { PillNav } from '../ui/PillNav/PillNav'
import { SaveFailedBanner } from '../ui/SaveFailedBanner/SaveFailedBanner'
import { StaleCalendarBanner } from '../ui/StaleCalendarBanner/StaleCalendarBanner'
import { useCalmFrame, useGearHidden } from './calmScreens'
import { AppRoutes } from './routes'
import styles from './Shell.module.css'

/** The frame around every screen: the background, settings gear, current screen, small orb and floating nav. */
export function Shell() {
  useRouteActivity()
  const calm = useCalmFrame()
  const gearHidden = useGearHidden()
  const wide = useWideLayout()
  const { pathname } = useLocation()
  useReminderSync() // keeps the reminders server up to date (does nothing unless reminders are on)
  const staleSince = useCalendarSync() // brings new assignments from the college calendar (does nothing unless it is connected)

  // Any press on a button, link, checkbox... EXCEPT the navigation icons makes the small orb take one breath.
  // (A press in the navigation pours the orb into that icon instead.)
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('nav')) return
      if (target.closest('a, button, input, label, summary, [role="button"], [role="checkbox"], [role="radio"]')) fireTap()
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  // Calm screens scroll as a page, so a new screen must start at its top and not where the last one was left.
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [pathname])

  return (
    <div className={styles.shell} data-calm={calm} data-backdrop={!wide} data-note={staleSince !== undefined}>
      {wide ? <OrbBackdrop /> : <Backdrop fadeAtMenu={calm} cards={!calm || pathname === '/settings'} />}
      <SaveFailedBanner />
      <NavLink to="/settings" className={styles.gear} data-hidden={gearHidden} aria-label="הגדרות">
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
      <StaleCalendarBanner since={staleSince} />
      <OrbDock quiet={calm} />
      <PillNav quiet={calm} />
    </div>
  )
}
