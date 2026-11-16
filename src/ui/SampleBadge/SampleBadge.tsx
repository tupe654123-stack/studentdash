import { useAppData } from '../../data/store'
import styles from './SampleBadge.module.css'

/** "נתוני דוגמה" label, shown only while the app is displaying built-in sample data. */
export function SampleBadge() {
  const { data } = useAppData()
  if (!data.isSample) return null
  return <p className={styles.badge}>נתוני דוגמה</p>
}
