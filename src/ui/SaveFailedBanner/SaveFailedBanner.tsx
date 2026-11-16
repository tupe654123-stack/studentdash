import { Link, useLocation } from 'react-router'
import { useAppData } from '../../data/store'
import styles from './SaveFailedBanner.module.css'

/** A thin warning at the top of every screen when the phone refused to save. Settings shows its own, bigger alert. */
export function SaveFailedBanner() {
  const { saveFailed } = useAppData()
  const { pathname } = useLocation()
  if (!saveFailed || pathname.startsWith('/settings')) return null
  return (
    <div role="alert" className={styles.banner}>
      <span>השמירה נכשלה. ייצא גיבוי עכשיו</span>
      <Link to="/settings" className={styles.link}>
        להגדרות
      </Link>
    </div>
  )
}
