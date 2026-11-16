// Every speed and duration of the orb in ONE place. Want it faster or slower? Change a number here.
export const ORB_TIMING = {
  /**
   * How quickly the dock orb "opens" (grows and starts to ripple) when work starts, and how slowly it
   * "closes" (settles back) when work ends. Seconds until it is about 63% of the way; it is nearly done at 3x.
   */
  openSeconds: 0.35,
  closeSeconds: 0.8,
  /** Turns per second-ish at rest, and while working. */
  idleSpin: 0.22,
  workSpin: 0.7,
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

/** How big and how lively the dock orb gets while it is working. Smaller numbers = calmer. */
export const ORB_SHAPE = {
  /** The whole sphere gets this much bigger when fully open. */
  bloom: 0.1,
  /** The surface ripples by this much at rest, and this much more when working. */
  rippleRest: 0.05,
  rippleWork: 0.09,
  /** While the dots pour to an icon the orb stays this calm (0..1), so the stream is clean. */
  pourActivity: 0.25,
} as const
