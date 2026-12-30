import { BACKGROUNDS } from '../../domain/backgrounds'
import { useAppearance } from '../../hooks/useAppearance'
import styles from './Backdrop.module.css'
import { pictureOf } from './pictures'
import { Sky } from './sky/Sky'

interface BackdropProps {
  /** Rows dissolve into the background before they meet the menu. */
  fadeAtMenu: boolean
}

/**
 * What is behind every screen on the phone, chosen in Settings. Decorative only.
 * The fade at the menu is a second copy of the background, in front of the content and masked to the bottom of the
 * screen. That way it always matches what is behind it, and no edge can show.
 */
export function Backdrop({ fadeAtMenu }: BackdropProps) {
  const { theme, background } = useAppearance()
  if (BACKGROUNDS[background].kind === 'sky') return <Sky fadeAtMenu={fadeAtMenu} />

  const look = { background: pictureOf(background, theme) }
  return (
    <>
      <div className={styles.back} style={look} data-background={background} aria-hidden="true" />
      {fadeAtMenu && <div className={styles.front} style={look} aria-hidden="true" />}
    </>
  )
}
