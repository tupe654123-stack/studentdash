import type { CSSProperties, ReactNode } from 'react'
import { Reveal } from '../Reveal/Reveal'
import styles from './CalmPage.module.css'

/** A screen in the calm look (docs/DESIGN.md section 11): everything lies on the page itself and scrolls with it. */
export function CalmPage({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>
}

interface AddButtonProps {
  /** What is added, for screen readers: "הוספת מבחן". */
  label: string
  onClick: () => void
}

/** The plus in the top corner, where the settings gear is on the other screens. A calm screen has one corner button. */
export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <button type="button" className={styles.corner} aria-label={label} onClick={onClick}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  )
}

interface CalmRowProps {
  /** The course colour (hex), shown as a thin quiet line. */
  color: string
  title: ReactNode
  /** Quieter lines under the title. */
  details?: ReactNode
  /** What stands at the end of the row: a time, or the days left. */
  end?: ReactNode
  /** What a press does, said before the row's text to screen readers: "עריכת המבחן". */
  action: string
  onPress: () => void
  revealIndex?: number
}

/** One line of a list. The whole row is the button, so it needs no icon of its own. */
export function CalmRow({ color, title, details, end, action, onPress, revealIndex }: CalmRowProps) {
  return (
    <Reveal as="li" index={revealIndex} className={styles.item} style={{ '--c': color } as CSSProperties}>
      <button type="button" className={styles.row} onClick={onPress}>
        <span className={styles.bar} aria-hidden="true" />
        <span className={styles.text}>
          <span className={styles.title}>
            <span className={styles.spoken}>{action}: </span>
            {title}
          </span>
          {details && <span className={styles.details}>{details}</span>}
        </span>
        {end && <span className={styles.end}>{end}</span>}
      </button>
    </Reveal>
  )
}
