// "The orb pours into the tapped icon": the maths of one dot's journey. Pure functions.
// Every dot leaves the sphere (the leaving is spread over a fraction of a second, so it looks like a stream),
// curves down to the icon, shrinks and fades as it reaches it (the icon absorbs it: nothing stays behind as a blob),
// and later the orb condenses again: each dot appears faintly in a wide cloud around its place and gathers into it
// (the dots that left last are the first to come back). Positions are in pixels, 0,0 = orb centre.

export const POUR_TIMING = {
  /** Dots do not all leave at once: departures are spread over this many seconds. */
  departStagger: 0.3,
  /** Seconds one dot takes to reach the icon. */
  travel: 0.55,
  /** A short pause with no dots visible, while the icon glows, before the orb is born again. */
  hold: 0.18,
  /** Return starts are spread over this many seconds too (the last to leave is the first to come back). */
  returnStagger: 0.25,
  /** Seconds one dot takes to gather back into its place. */
  returnTravel: 0.95,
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
  /** Canvas pixels per CSS pixel (the screen's pixel ratio), so the cloud has the same size on every screen. Default 1. */
  unit?: number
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
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3)
/** How wide the cloud is (CSS pixels) that the dots condense from. */
const CLOUD_RADIUS = 54

const smooth = (t: number): number => t * t * (3 - 2 * t)

/** Where a dot ends its flight: right at the icon (it is invisible by then, so this is not seen as a blob). */
function landingPoint(targetX: number, targetY: number, h: number): { x: number; y: number } {
  const angle = h * Math.PI * 2 * 5
  const radius = 5 * ((h * 7.3) % 1)
  return { x: targetX + Math.cos(angle) * radius, y: targetY + Math.sin(angle) * radius * 0.7 }
}

export function pourPosition({ x, y, targetX, targetY, h, elapsed, unit = 1 }: PourInput): PourOutput {
  const { departStagger, travel, hold, returnStagger, returnTravel } = POUR_TIMING
  const outProgress = clamp01((elapsed - h * departStagger) / travel)
  const returnStart = departStagger + travel + hold + (1 - h) * returnStagger
  const backProgress = clamp01((elapsed - returnStart) / returnTravel)

  if (backProgress >= 1 - 1e-9) return { x, y, scale: 1, fade: 1, glow: 0 }

  if (backProgress > 0) {
    // Condensing: the dot starts faint in a cloud around its place (its own direction and distance) and gathers in.
    const gather = 1 - easeOutCubic(backProgress)
    const angle = ((h * 91.7) % 1) * Math.PI * 2
    const reach = CLOUD_RADIUS * unit * (0.4 + 0.6 * h) * gather
    return {
      x: x + Math.cos(angle) * reach,
      y: y + Math.sin(angle) * reach,
      scale: smooth(clamp01(backProgress / 0.5)),
      fade: smooth(clamp01(backProgress / 0.5)),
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
