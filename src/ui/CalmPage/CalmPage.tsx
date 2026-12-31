import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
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

interface MoreButtonProps {
  onClick: () => void
}

/** The three dots in the top corner: opens what can be done on this screen. */
export function MoreButton({ onClick }: MoreButtonProps) {
  return (
    <button type="button" className={styles.corner} aria-label="פעולות" onClick={onClick}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
  )
}

/** The way back, at the start of the top line. */
export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={styles.back}>
      ‹ {children}
    </Link>
  )
}

/** The big name of a screen, with one quiet line under it. */
export function CalmTitle({ children, summary }: { children: ReactNode; summary?: ReactNode }) {
  return (
    <>
      <Reveal as="h1" index={0} className={styles.heading}>
        {children}
      </Reveal>
      {summary && (
        <Reveal as="p" index={1} className={styles.summary}>
          {summary}
        </Reveal>
      )}
    </>
  )
}

interface CalmListProps {
  /** The heading above the list. */
  title: string
  /** A thin line above the heading. A screen has at most one. */
  line?: boolean
  children: ReactNode
}

/** A heading and its rows. */
export function CalmList({ title, line = false, children }: CalmListProps) {
  return (
    <section className={styles.section} data-line={line}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <ul className={styles.list} aria-label={title}>
        {children}
      </ul>
    </section>
  )
}

interface CalmRowProps {
  /** The course colour (hex), shown as a thin quiet line. */
  color?: string
  title: ReactNode
  /** Quieter lines under the title. */
  details?: ReactNode
  /** What stands at the end of the row: a time, or the days left. */
  end?: ReactNode
  /** A small arrow at the end: the press leads to another place. */
  arrow?: boolean
  /** Said before the row's text to screen readers: "עריכת המבחן". */
  action?: string
  /** What a press does: runs this, or opens a screen (`to`). With neither, the row is only text. */
  onPress?: () => void
  to?: string
  revealIndex?: number
}

/** One line of a list. The whole row is the button or the link, so it needs no icon of its own. */
export function CalmRow({ color, title, details, end, arrow = false, action, onPress, to, revealIndex }: CalmRowProps) {
  const content = (
    <>
      {color && <span className={styles.bar} aria-hidden="true" />}
      <span className={styles.text}>
        <span className={styles.title}>
          {action && <span className={styles.spoken}>{action}: </span>}
          {title}
        </span>
        {details && <span className={styles.details}>{details}</span>}
      </span>
      {end && <span className={styles.end}>{end}</span>}
      {arrow && (
        <span className={styles.end} aria-hidden="true">
          ›
        </span>
      )}
    </>
  )
  return (
    <Reveal as="li" index={revealIndex} className={styles.item} style={{ '--c': color } as CSSProperties}>
      {to !== undefined ? (
        <Link to={to} className={styles.row}>
          {content}
        </Link>
      ) : onPress ? (
        <button type="button" className={styles.row} onClick={onPress}>
          {content}
        </button>
      ) : (
        <div className={styles.row}>{content}</div>
      )}
    </Reveal>
  )
}
