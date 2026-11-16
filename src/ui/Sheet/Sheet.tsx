import type { CSSProperties, ReactNode } from 'react'
import styles from './Sheet.module.css'

interface SheetProps {
  children: ReactNode
  /** Distance from the top of the screen in px (default 376, as in the Today mockup). */
  top?: number
}

/** The light surface that rises from the bottom and holds a screen's lists. */
export function Sheet({ children, top }: SheetProps) {
  const style = top === undefined ? undefined : ({ '--sheet-top': `${top}px` } as CSSProperties)
  return (
    <section className={`${styles.sheet} rise`} style={style}>
      <div className={styles.handle} aria-hidden="true" />
      {children}
    </section>
  )
}
