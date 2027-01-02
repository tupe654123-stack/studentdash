import { Link, useLocation } from 'react-router'
import styles from './StaleCalendarBanner.module.css'

const day = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric' })

interface StaleCalendarBannerProps {
  /** When the college calendar was last read (epoch ms). Undefined while the sync works or nothing is connected. */
  since: number | undefined
}

/** A quiet note: the college calendar could not be read for days, so a new deadline may be missing. Settings shows its own status. */
export function StaleCalendarBanner({ since }: StaleCalendarBannerProps) {
  const { pathname } = useLocation()
  if (since === undefined || pathname.startsWith('/settings')) return null
  return (
    <Link to="/settings" className={styles.note}>
      <span>
        יומן המכללה לא התעדכן מאז <bdi>{day.format(since)}</bdi>
      </span>
      <span className={styles.go}>להגדרות</span>
    </Link>
  )
}
