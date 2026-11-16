import type { CSSProperties, ReactNode } from 'react'
import { Reveal } from '../Reveal/Reveal'
import styles from './Sheet.module.css'

interface SheetProps {
  children: ReactNode
  /** Distance from the top of the screen in px (default 376, as in the Today mockup). */
  top?: number
  /** Where in the screen's build-up the sheet appears (see Reveal). */
  revealIndex?: number
}

/** The surface that rises from the bottom and holds a screen's lists. */
export function Sheet({ children, top, revealIndex = 0 }: SheetProps) {
  const style = top === undefined ? undefined : ({ '--sheet-top': `${top}px` } as CSSProperties)
  return (
    <Reveal as="section" index={revealIndex} className={styles.sheet} style={style}>
      <div className={styles.handle} aria-hidden="true" />
      {children}
    </Reveal>
  )
}
