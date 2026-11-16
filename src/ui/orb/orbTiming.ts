// Every speed and duration of the orb in ONE place. Want it faster or slower? Change a number here.
export const ORB_TIMING = {
  /** How fast the dock orb eases into its "working" look (0..1 per frame; higher = quicker). */
  workEase: 0.12,
  /** Turns per second-ish at rest, and while working. */
  idleSpin: 0.35,
  workSpin: 1.25,
  /** How long the orb works after a screen change (milliseconds). */
  routeWorkMs: 450,
  /** The status text appears only if the work lasts longer than this (milliseconds). */
  statusAfterMs: 600,
  /** Seconds for the border light to run once around the navigation pill. */
  sweepSeconds: 1.2,
  /** Frame rate in "calm" motion (full motion uses the screen's own rate). */
  calmFps: 30,
} as const
