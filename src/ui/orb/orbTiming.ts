// Every speed and duration of the orb in ONE place. Want it faster or slower? Change a number here.
export const ORB_TIMING = {
  /**
   * How quickly the dock orb "opens" (grows and starts to ripple) when work starts, and how slowly it
   * "closes" (settles back) when work ends. Seconds until it is about 63% of the way; it is nearly done at 3x.
   */
  openSeconds: 0.35,
  closeSeconds: 0.8,
  /** How fast the sphere turns (turns per second, roughly). It turns at the same calm speed while breathing. */
  idleSpin: 0.22,
  /** One breath of the small orb (in and out) after a tap or while the app works: seconds. */
  breathSeconds: 2.4,
  /** How long the orb works after a screen change (milliseconds): long enough to see it open and start to close. */
  routeWorkMs: 1100,
  /** The status text appears only if the work lasts longer than this (milliseconds). Longer than a screen change. */
  statusAfterMs: 1600,
  /** Seconds for the border light to run once around the navigation pill: while working, and while idle. */
  sweepSeconds: 2.4,
  idleSweepSeconds: 9,
  /** Frame rate in "calm" motion (full motion uses the screen's own rate). */
  calmFps: 30,
  /** The longest time step the animation takes in one frame: a browser hiccup becomes a small slowdown, not a jump. */
  maxStepSeconds: 0.05,
} as const

/** How the dock orb looks. Smaller numbers = calmer. */
export const ORB_SHAPE = {
  /** How much bigger the whole sphere gets at the top of a breath. */
  bloom: 0.14,
  /** The surface always ripples by this much, gently. It does NOT ripple harder while breathing. */
  rippleRest: 0.05,
} as const
