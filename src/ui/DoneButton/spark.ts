// THE SPARK: what happens around the ring when an assignment is marked as submitted.
// The ring takes a small breath, and a few dots in the colours of the chosen background drift a short way out of it and fade.
// Every number that shapes it is in SPARK: change them here to make it bigger, slower or denser.
import type { Motion } from '../../domain/types'

export const SPARK = {
  /** How many dots leave the ring. */
  dots: 26,
  /** The nearest and the farthest a dot travels from the middle of the ring, in px. */
  nearPx: 15,
  farPx: 39,
  /** The smallest dot, in px, and how much bigger the other two sizes are. */
  dotPx: 2.3,
  dotStepPx: 0.8,
  /** How long the nearest dot lives, and how much longer the farthest one does. */
  ms: 820,
  extraMs: 260,
  /** The dots wait for the check mark to land. */
  delayMs: 70,
  breathMs: 460,
} as const

/** The angle between neighbouring dots that spreads them evenly, like the seeds of a sunflower. */
const GOLDEN_ANGLE = 2.39996

/** Plays the spark around `ring`. Motion "calm" keeps only the breath, and "off" plays nothing. */
export function playSpark(ring: HTMLElement, motion: Motion): void {
  if (motion === 'off' || typeof ring.animate !== 'function') return

  ring.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(0.86)', offset: 0.25 },
      { transform: 'scale(1.07)', offset: 0.6 },
      { transform: 'scale(1)' },
    ],
    { duration: SPARK.breathMs, easing: 'ease-out' },
  )
  if (motion === 'calm') return

  const box = ring.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  for (let index = 0; index < SPARK.dots; index++) {
    const angle = index * GOLDEN_ANGLE
    const reach = Math.sqrt((index + 1) / SPARK.dots) // 0..1, more dots far out than close in
    const distance = SPARK.nearPx + reach * (SPARK.farPx - SPARK.nearPx)
    const size = SPARK.dotPx + (index % 3) * SPARK.dotStepPx
    const low = Math.round(((Math.sin(angle) * reach + 1) / 2) * 100) // 0 = top of the spark, 100 = bottom

    const dot = document.createElement('span')
    dot.setAttribute('aria-hidden', 'true')
    Object.assign(dot.style, {
      position: 'fixed',
      zIndex: '6',
      left: `${x - size / 2}px`,
      top: `${y - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: '50%',
      pointerEvents: 'none',
      background: `color-mix(in srgb, color-mix(in srgb, var(--p3) ${low}%, var(--p2)) 72%, var(--muted))`,
    })
    document.body.append(dot)

    const at = (share: number, turn: number): string =>
      `translate(${Math.cos(angle + turn) * distance * share}px, ${Math.sin(angle + turn) * distance * share}px)`
    const flight = dot.animate(
      [
        { transform: at(0.35, -0.25), opacity: 0 },
        { transform: at(0.68, -0.08), opacity: 0.95, offset: 0.28 },
        { transform: at(1, 0.08), opacity: 0 },
      ],
      {
        duration: SPARK.ms + reach * SPARK.extraMs,
        delay: SPARK.delayMs + (index % 5) * 14,
        easing: 'cubic-bezier(0.16, 0.7, 0.3, 1)',
        fill: 'both',
      },
    )
    flight.onfinish = flight.oncancel = () => dot.remove()
  }
}
