import type { CSSProperties, ReactNode } from 'react'
import styles from './ListRow.module.css'

interface ListRowProps {
  /** The course color (hex). Colors the side bar and the glow when pressed. */
  color: string
  children: ReactNode
  /** Use "li" inside a <ul> (default) or "div" on its own. */
  as?: 'li' | 'div'
}

/** One row of a list: a colored bar on the side, then the content. */
export function ListRow({ color, children, as: Tag = 'li' }: ListRowProps) {
  return (
    <Tag className={`${styles.row} press`} style={{ '--c': color } as CSSProperties}>
      <span className={styles.bar} aria-hidden="true" />
      {children}
    </Tag>
  )
}
