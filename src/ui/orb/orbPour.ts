// "The orb pours into the tapped icon": the maths of one dot's journey. Pure functions.
// Every dot leaves the sphere (the leaving is spread over a fraction of a second, so it looks like a stream),
// curves down to the icon, shrinks and fades as it reaches it (the icon absorbs it: nothing stays behind as a blob),
// and later the orb is born again: each dot grows from the orb's centre out to its place on the sphere, with a little
// overshoot and swirl (the dots that left last are the first to come back). Positions are in pixels, 0,0 = orb centre.

export const POUR_TIMING = {
  /** Dots do not all leave at once: departures are spread over this many seconds. */
  departStagger: 0.3,
  /** Seconds one dot takes to reach the icon. */
  travel: 0.55,
  /** A short pause with no dots visible, while the icon glows, before the orb is born again. */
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
  /** Multiplier for the dot size: it shrinks on the way to the icon and grows when the orb is born again. */
  scale: number
  /** 0..1: how visible the dot is. 0 = gone (absorbed by the icon). */
  fade: number
  /** 0..1: extra brightness while the dot flies to the icon. */
  glow: number
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const BACK = 1.2
/** Goes a little past 1 and settles: the dots overshoot their place and fall back into it. */
const easeOutBack = (t: number): number => 1 + (BACK + 1) * Math.pow(t - 1, 3) + BACK * Math.pow(t - 1, 2)

const smooth = (t: number): number => t * t * (3 - 2 * t)

/** Where a dot ends its flight: right at the icon (it is invisible by then, so this is not seen as a blob). */
function landingPoint(targetX: number, targetY: number, h: number): { x: number; y: number } {
  const angle = h * Math.PI * 2 * 5
  const radius = 5 * ((h * 7.3) % 1)
  return { x: targetX + Math.cos(angle) * radius, y: targetY + Math.sin(angle) * radius * 0.7 }
}

export function pourPosition({ x, y, targetX, targetY, h, elapsed }: PourInput): PourOutput {
  const { departStagger, travel, hold, returnStagger, returnTravel } = POUR_TIMING
  const outProgress = clamp01((elapsed - h * departStagger) / travel)
  const returnStart = departStagger + travel + hold + (1 - h) * returnStagger
  const backProgress = clamp01((elapsed - returnStart) / returnTravel)

  if (backProgress >= 1 - 1e-9) return { x, y, scale: 1, fade: 1, glow: 0 }

  if (backProgress > 0) {
    // Born again: from the orb's centre out to the dot's place (eased with an overshoot), bent sideways in the middle.
    const eased = easeOutBack(backProgress)
    const length = Math.hypot(x, y) || 1
    const swirl = Math.sin(Math.PI * backProgress) * (h - 0.5) * 40
    return {
      x: x * eased + (-y / length) * swirl,
      y: y * eased + (x / length) * swirl,
      scale: smooth(clamp01(backProgress / 0.6)),
      fade: smooth(clamp01(backProgress / 0.35)),
      glow: 0,
    }
  }

  // Out to the icon along a curve that bends sideways, so the dots flow like a poured stream; in the last part
  // of the flight the dot shrinks and fades until the icon has absorbed it.
  const landing = landingPoint(targetX, targetY, h)
  const eased = easeInOutCubic(outProgress)
  const dx = targetX - x
  const dy = targetY - y
  const length = Math.hypot(dx, dy) || 1
  const bend = (h - 0.5) * 36
  const controlX = x + dx * 0.15 + (-dy / length) * bend
  const controlY = y + dy * 0.55 + (dx / length) * bend
  const inverse = 1 - eased
  const absorbed = smooth(clamp01((outProgress - 0.5) / 0.4)) // fully gone a little BEFORE landing: no sparkle is left at the icon
  return {
    x: inverse * inverse * x + 2 * inverse * eased * controlX + eased * eased * landing.x,
    y: inverse * inverse * y + 2 * inverse * eased * controlY + eased * eased * landing.y,
    scale: 1 - 0.9 * absorbed,
    fade: 1 - absorbed,
    glow: outProgress,
  }
}

/** 0..1: the bright flash at the icon when the dots land. */
export function pourFlash(elapsed: number): number {
  return Math.exp(-Math.pow((elapsed - POUR_ARRIVE_SECONDS) / 0.25, 2))
}
