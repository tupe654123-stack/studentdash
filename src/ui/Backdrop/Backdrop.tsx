import { useAppearance } from '../../hooks/useAppearance'
import styles from './Backdrop.module.css'
import { lookOf } from './lookOf'
import { Sky } from './sky/Sky'

interface BackdropProps {
  /** Rows dissolve into the background before they meet the menu. */
  fadeAtMenu: boolean
  /** The screen has filled surfaces with small text on them, so the moon stays hidden while it is low. */
  cards: boolean
}

/**
 * What is behind every screen on the phone, chosen in Settings. Decorative only.
 * The fade at the menu is a second copy of the background, in front of the content and masked to the bottom of the
 * screen. That way it always matches what is behind it, and no edge can show.
 */
export function Backdrop({ fadeAtMenu, cards }: BackdropProps) {
  const { theme, background } = useAppearance()
  if (background === 'sky') return <Sky fadeAtMenu={fadeAtMenu} cards={cards} />

  const look = { background: lookOf(background, theme) }
  return (
    <>
      <div className={styles.back} style={look} data-background={background} aria-hidden="true" />
      {fadeAtMenu && <div className={styles.front} style={look} aria-hidden="true" />}
    </>
  )
}
