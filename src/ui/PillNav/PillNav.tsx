import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useActivity } from '../../hooks/useActivity'
import { POUR_ARRIVE_SECONDS, POUR_TOTAL_SECONDS } from '../orb/orbPour'
import { firePour } from '../orb/pourBus'
import styles from './PillNav.module.css'

interface NavItem {
  to: string
  label: string
  /** Match the path exactly (needed for "/", which is a prefix of every route). */
  end?: boolean
  /** Screens without an item of their own, reached from this one. */
  leadsTo?: string[]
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
    leadsTo: ['/timetable', '/changes'],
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

/** The place of the lit item, or -1 on a screen that belongs to none of them (settings). */
function litIndex(pathname: string): number {
  return ITEMS.findIndex(({ to, end, leadsTo = [] }) => [to, ...leadsTo].some((path) => pathname === path || (!end && pathname.startsWith(`${path}/`))))
}

/**
 * The light behind the current item on calm screens. It flows to the next one like a drop: the front edge hurries
 * ahead, the back edge follows. The two edges are CSS transitions, see "FLOW" in the stylesheet.
 */
function Flow({ lit }: { lit: number }) {
  const [flow, setFlow] = useState({ at: Math.max(lit, 0), toward: 'end' })
  if (lit >= 0 && lit !== flow.at) setFlow({ at: lit, toward: lit > flow.at ? 'end' : 'start' })
  const edges = { '--nav-start': flow.at, '--nav-end': ITEMS.length - 1 - flow.at } as CSSProperties
  return <span className={styles.flow} data-flow data-toward={flow.toward} data-lit={lit >= 0} style={edges} aria-hidden="true" />
}

/** The floating pill at the bottom of the screen. `quiet` (calm screens) is a flat pill without the border light. */
export function PillNav({ quiet = false }: { quiet?: boolean }) {
  const { working } = useActivity()
  const lit = litIndex(useLocation().pathname)
  const [splashTo, setSplashTo] = useState<string | null>(null)
  const splashTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(splashTimer.current), [])

  /** A tap: the small orb pours towards this icon (it listens on the pour bus) and the icon gets its splash. */
  function onTap(event: MouseEvent<HTMLAnchorElement>, to: string): void {
    const icon = event.currentTarget.querySelector('svg') ?? event.currentTarget
    const box = icon.getBoundingClientRect()
    firePour({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
    setSplashTo(to)
    window.clearTimeout(splashTimer.current)
    splashTimer.current = window.setTimeout(() => setSplashTo(null), POUR_TOTAL_SECONDS * 1000)
  }

  return (
    <nav
      className={styles.nav}
      aria-label="ניווט ראשי"
      data-working={working}
      data-quiet={quiet}
      style={{ '--pour-arrive': `${POUR_ARRIVE_SECONDS}s` } as CSSProperties}
    >
      <div className={styles.pill}>
        {quiet ? (
          <Flow lit={lit} />
        ) : (
          <>
            <span data-beam="glow" className={styles.beamGlow} aria-hidden="true">
              <span className={styles.beamGlowRing} />
            </span>
            <span data-beam="line" className={styles.beamLine} aria-hidden="true" />
          </>
        )}
        {ITEMS.map((item, index) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={styles.item}
            data-splash={splashTo === item.to}
            data-lit={index === lit}
            onClick={(event) => onTap(event, item.to)}
          >
            {item.icon}
            <span className={styles.label}>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
