import type { CSSProperties, ReactNode } from 'react'
import { Reveal } from '../Reveal/Reveal'
import styles from './ListRow.module.css'

interface ListRowProps {
  /** The course color (hex). Colors the side bar and the glow when pressed. */
  color: string
  children: ReactNode
  /** Use "li" inside a <ul> (default) or "div" on its own. */
  as?: 'li' | 'div'
  /** Where in the screen's build-up this row appears (see Reveal). */
  revealIndex?: number
  /** True only if tapping the row does something. Then it grows a little when pressed. */
  pressable?: boolean
  /** The calm look: no card around the row, only a thin quiet bar. */
  plain?: boolean
}

/** One row of a list: a colored bar on the side, then the content. */
export function ListRow({ color, children, as: Tag = 'li', revealIndex = 0, pressable = false, plain = false }: ListRowProps) {
  return (
    <Reveal
      as={Tag}
      index={revealIndex}
      className={[plain ? styles.plain : styles.row, pressable && 'press'].filter(Boolean).join(' ')}
      style={{ '--c': color } as CSSProperties}
    >
      <span className={styles.bar} aria-hidden="true" />
      {children}
    </Reveal>
  )
}
