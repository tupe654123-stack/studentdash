import { useLocation } from 'react-router'
import { ThinkingOrb } from '../orb/ThinkingOrb'
import styles from './OrbBackdrop.module.css'

/**
 * The big, faint orb behind the content. It is decorative only: it is NEVER reactive (it ignores
 * the working state and menu actions) and it keeps clear of the text. On every screen except
 * Today it moves a little away and gets even fainter.
 */
export function OrbBackdrop() {
  const { pathname } = useLocation()
  return (
    <div className={styles.backdrop} data-away={pathname !== '/'} data-reactive="false" aria-hidden="true">
      <ThinkingOrb variant="backdrop" reactive={false} />
    </div>
  )
}
