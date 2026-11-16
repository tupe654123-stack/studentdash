import styles from './ScreenHeader.module.css'

interface ScreenHeaderProps {
  /** Small accent line above the title. */
  kicker: string
  title: string
  subtitle?: string
}

/** The big title block at the top of a screen (kicker, title, optional subtitle). */
export function ScreenHeader({ kicker, title, subtitle }: ScreenHeaderProps) {
  return (
    <header className={styles.header}>
      <p className={styles.kicker}>{kicker}</p>
      <h1 className={styles.title}>{title}</h1>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
    </header>
  )
}
