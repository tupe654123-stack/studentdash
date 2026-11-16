// "The orb pours towards the tapped icon": the maths of one dot's journey. Pure functions.
// Every dot leaves the sphere (the leaving is spread over a fraction of a second, so it looks like a stream),
// curves down to the icon and gathers there in a small splash, and then returns to its place on the sphere with a
// little overshoot and swirl (the dots that left last come back first). Positions are in pixels, 0,0 = orb centre.

export const POUR_TIMING = {
  /** Dots do not all leave at once: departures are spread over this many seconds. */
  departStagger: 0.3,
  /** Seconds one dot takes to reach the icon. */
  travel: 0.55,
  /** The splash: how long the dots stay gathered at the icon. */
  hold: 0.18,
  /** Return starts are spread over this many seconds too (the last to leave is the first to come back). */
  returnStagger: 0.25,
  /** Seconds one dot takes to fly back to its place. */
  returnTravel: 0.75,
} as const

/** The whole pour, from the tap until the last dot is back. */
export const POUR_TOTAL_SECONDS =
  POUR_TIMING.departStagger + POUR_TIMING.travel + POUR_TIMING.hold + POUR_TIMING.returnStagger + POUR_TIMING.returnTravel

/** About when the dots land at the icon (the moment of the splash). */
export const POUR_ARRIVE_SECONDS = POUR_TIMING.departStagger / 2 + POUR_TIMING.travel

export interface PourInput {
  /** Where the dot is on the sphere right now. */
  x: number
  y: number
  /** Where the icon is. */
  targetX: number
  targetY: number
  /** The dot's own seed, 0..1. */
  h: number
  /** Seconds since the tap. */
  elapsed: number
}

export interface PourOutput {
  x: number
  y: number
  /** Multiplier for the dot size: it shrinks on the way to the icon. */
  scale: number
  /** 0..1: extra brightness, strongest while the dot is at the icon. */
  glow: number
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const BACK = 1.2
/** Goes a little past 1 and settles: the dots overshoot their place and fall back into it. */
const easeOutBack = (t: number): number => 1 + (BACK + 1) * Math.pow(t - 1, 3) + BACK * Math.pow(t - 1, 2)

/** Where a dot waits around the icon: a small cloud that opens a little during the splash. */
function clusterPoint(targetX: number, targetY: number, h: number, elapsed: number): { x: number; y: number } {
  const splash = Math.exp(-Math.pow((elapsed - POUR_ARRIVE_SECONDS) / 0.3, 2))
  const angle = h * Math.PI * 2 * 5 + elapsed * 2
  const radius = 4 + 10 * ((h * 7.3) % 1) + 6 * splash
  return { x: targetX + Math.cos(angle) * radius, y: targetY + Math.sin(angle) * radius * 0.7 }
}

export function pourPosition({ x, y, targetX, targetY, h, elapsed }: PourInput): PourOutput {
  const { departStagger, travel, hold, returnStagger, returnTravel } = POUR_TIMING
  const outProgress = clamp01((elapsed - h * departStagger) / travel)
  const returnStart = departStagger + travel + hold + (1 - h) * returnStagger
  const backProgress = clamp01((elapsed - returnStart) / returnTravel)

  if (backProgress >= 1 - 1e-9) return { x, y, scale: 1, glow: 0 }
  const cluster = clusterPoint(targetX, targetY, h, elapsed)

  if (backProgress > 0) {
    // Back to the sphere: eased with an overshoot, and bent sideways (a swirl) in the middle of the way.
    const eased = easeOutBack(backProgress)
    const dx = x - cluster.x
    const dy = y - cluster.y
    const length = Math.hypot(dx, dy) || 1
    const swirl = Math.sin(Math.PI * backProgress) * (h - 0.5) * 60
    return {
      x: cluster.x + dx * eased + (-dy / length) * swirl,
      y: cluster.y + dy * eased + (dx / length) * swirl,
      scale: 0.6 + 0.4 * backProgress,
      glow: 1 - backProgress,
    }
  }

  // Out to the icon along a curve that bends sideways, so the dots flow like a poured stream.
  const eased = easeInOutCubic(outProgress)
  const dx = targetX - x
  const dy = targetY - y
  const length = Math.hypot(dx, dy) || 1
  const bend = (h - 0.5) * 36
  const controlX = x + dx * 0.15 + (-dy / length) * bend
  const controlY = y + dy * 0.55 + (dx / length) * bend
  const inverse = 1 - eased
  return {
    x: inverse * inverse * x + 2 * inverse * eased * controlX + eased * eased * cluster.x,
    y: inverse * inverse * y + 2 * inverse * eased * controlY + eased * eased * cluster.y,
    scale: 1 - 0.4 * outProgress,
    glow: outProgress,
  }
}

/** 0..1: the bright flash at the icon when the dots land. */
export function pourFlash(elapsed: number): number {
  return Math.exp(-Math.pow((elapsed - POUR_ARRIVE_SECONDS) / 0.25, 2))
}
