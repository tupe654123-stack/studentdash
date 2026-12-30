import type { ReactNode } from 'react'
import { Reveal } from '../Reveal/Reveal'
import styles from './ScreenHeader.module.css'

interface ScreenHeaderProps {
  /** Small accent line above the title. */
  kicker: string
  title: string
  subtitle?: string
  /** A small button at the end of the subtitle line. */
  action?: ReactNode
}

/** The big title block at the top of a screen (kicker, title, optional subtitle). */
export function ScreenHeader({ kicker, title, subtitle, action }: ScreenHeaderProps) {
  return (
    <header className={styles.header}>
      <Reveal as="p" index={0} className={styles.kicker}>
        {kicker}
      </Reveal>
      <Reveal as="h1" index={1} className={styles.title}>
        {title}
      </Reveal>
      {subtitle && (
        <Reveal index={2} className={styles.subtitleLine}>
          <p className={styles.subtitle}>{subtitle}</p>
          {action}
        </Reveal>
      )}
    </header>
  )
}
