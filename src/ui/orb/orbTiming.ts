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
} as const
