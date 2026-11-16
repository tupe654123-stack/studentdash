import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { useActivity } from '../../hooks/useActivity'
import styles from './PillNav.module.css'

interface NavItem {
  to: string
  label: string
  /** Match the path exactly (needed for "/", which is a prefix of every route). */
  end?: boolean
  icon: ReactNode
}

const iconProps = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

// Every item has an icon AND a label, always (project rule).
const ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'היום',
    end: true,
    icon: (
      <svg {...iconProps}>
        <path d="M4 11l8-7 8 7" />
        <path d="M6 10v10h12V10" />
      </svg>
    ),
  },
  {
    to: '/courses',
    label: 'קורסים',
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="6" width="18" height="12" rx="3" />
        <path d="M3 11h18" />
      </svg>
    ),
  },
  {
    to: '/tasks',
    label: 'מטלות',
    icon: (
      <svg {...iconProps}>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <path d="M4 6l1.2 1.2L7 5.4M4 12l1.2 1.2L7 11.4M4 18l1.2 1.2L7 17.4" />
      </svg>
    ),
  },
  {
    to: '/exams',
    label: 'מבחנים',
    icon: (
      <svg {...iconProps}>
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M4 10h16M9 3v4M15 3v4" />
      </svg>
    ),
  },
]

/** The floating pill at the bottom of the screen. */
export function PillNav() {
  const { working } = useActivity()
  return (
    <nav className={styles.nav} aria-label="ניווט ראשי" data-working={working}>
      <div className={styles.pill}>
        <span data-beam="glow" className={styles.beamGlow} aria-hidden="true">
          <span className={styles.beamGlowRing} />
        </span>
        <span data-beam="line" className={styles.beamLine} aria-hidden="true" />
        {ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={styles.item}>
            {item.icon}
            <span className={styles.label}>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
