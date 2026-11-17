import { useEffect, useRef } from 'react'
import { useActivity } from '../../hooks/useActivity'
import { useAppearance } from '../../hooks/useAppearance'
import { useWideLayout } from '../../hooks/useLayout'
import { breathAmount, breathPhaseFor, easeActivity, fibonacciSphere } from './orbMath'
import { subscribeOrbClock, setClockMotion } from './orbClock'
import { paintOrb, buildRamp } from './paintOrb'
import { POUR_TOTAL_SECONDS } from './orbPour'
import { subscribePour, subscribeTap } from './pourBus'
import { ORB_TIMING } from './orbTiming'
import styles from './ThinkingOrb.module.css'

/** Size on screen (CSS pixels), number of dots and dot size for each place the orb is used. */
const VARIANTS = {
  backdrop: { cssSize: 190, viewWidth: 190, viewHeight: 190, dots: fibonacciSphere(560), dotScale: 1.9, radiusFactor: 0.36 },
  // The dock orb opens up (grows) while working, so its sphere is smaller inside a bigger canvas: nothing gets cut off.
  // The canvas is also big enough to reach the navigation icons (the orb pours towards a tapped icon): on a phone they are
  // beside and below the orb; in the tablet layout (the icon rail) they are in a column above it, so the canvas is tall.
  dock: { cssSize: 108, viewWidth: 340, viewHeight: 210, dots: fibonacciSphere(150), dotScale: 1.5, radiusFactor: 0.3 },
  dockWide: { cssSize: 108, viewWidth: 260, viewHeight: 640, dots: fibonacciSphere(150), dotScale: 1.5, radiusFactor: 0.3 },
} as const

type VariantName = keyof typeof VARIANTS

interface ThinkingOrbProps {
  variant: 'backdrop' | 'dock'
  /** True = the orb turns busy while the app is working. The big background orb never does. */
  reactive: boolean
}

/** Busy only if this orb is meant to react AND the app is working. */
function useBusy(reactive: boolean): boolean {
  const { working } = useActivity()
  return reactive && working
}

/** A rotating cloud of light points. Purely decorative, so screen readers skip it. */
export function ThinkingOrb({ variant, reactive }: ThinkingOrbProps) {
  const { theme, colors, motion } = useAppearance()
  const wide = useWideLayout()
  /** The layout-specific set of sizes: the dock orb has a tall canvas in the tablet layout. */
  const sizes: VariantName = variant === 'dock' && wide ? 'dockWide' : variant
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const busy = useBusy(reactive)
  const busyRef = useRef(busy)
  /** A pour in progress: where the icon is (relative to the orb centre, in CSS pixels) and when it started (orb clock seconds). */
  const pourRef = useRef<{ x: number; y: number; startedAt: number } | null>(null)
  const clockRef = useRef(0)
  /** Set by a tap on a button or another action; the frame loop turns it into one breath. */
  const tapPendingRef = useRef(false)

  useEffect(() => {
    busyRef.current = busy
  }, [busy])

  useEffect(() => {
    setClockMotion(motion)
  }, [motion])

  // Only the small dock orb pours towards a tapped nav icon (never the big background one), and not when motion is off.
  useEffect(() => {
    if (variant !== 'dock' || !reactive || motion === 'off') return
    return subscribePour(({ x, y }) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return
      pourRef.current = { x: x - (rect.left + rect.width / 2), y: y - (rect.top + rect.height / 2), startedAt: clockRef.current }
    })
  }, [variant, reactive, motion])

  // A press on a button or any other action (not a navigation icon): one breath. Only the small dock orb, never when motion is off.
  useEffect(() => {
    if (variant !== 'dock' || !reactive || motion === 'off') return
    return subscribeTap(() => {
      tapPendingRef.current = true
    })
  }, [variant, reactive, motion])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { cssSize, viewWidth, viewHeight, dots, dotScale, radiusFactor } = VARIANTS[sizes]
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
    const size = Math.round(cssSize * pixelRatio)
    const view = { width: Math.round(viewWidth * pixelRatio), height: Math.round(viewHeight * pixelRatio) }
    canvas.width = view.width
    canvas.height = view.height
    const context = canvas.getContext('2d')
    const ramp = buildRamp(colors, theme)

    let activity = 0
    let rotation = 0
    /** When the current breath started (orb clock seconds), or null when the orb is at rest. */
    let breathStart: number | null = null
    let lastSeconds: number | null = null
    return subscribeOrbClock((seconds) => {
      const elapsed = lastSeconds === null ? 0 : Math.max(0, seconds - lastSeconds)
      lastSeconds = seconds
      clockRef.current = seconds
      let pour
      const active = pourRef.current
      if (active) {
        const sincePour = seconds - active.startedAt
        if (sincePour >= POUR_TOTAL_SECONDS) pourRef.current = null
        else pour = { targetX: active.x * pixelRatio, targetY: active.y * pixelRatio, elapsed: sincePour, unit: pixelRatio }
      }
      // The small orb breathes (one slow breath per tap, and continuously while the app works). While the dots pour to a
      // nav icon it stays calm. A new breath starts from however open the orb is now, so it never jumps.
      const period = ORB_TIMING.breathSeconds
      const wantsBreath = tapPendingRef.current || busyRef.current
      tapPendingRef.current = false
      if (pourRef.current !== null) {
        breathStart = null
        activity = easeActivity(activity, 0, elapsed)
      } else if (breathStart !== null && (busyRef.current || seconds - breathStart < period)) {
        activity = breathAmount(seconds - breathStart, period)
      } else if (wantsBreath) {
        breathStart = seconds - breathPhaseFor(activity, period)
        activity = breathAmount(seconds - breathStart, period)
      } else {
        breathStart = null
        activity = easeActivity(activity, 0, elapsed)
      }
      rotation += elapsed * ORB_TIMING.idleSpin
      if (context) {
        paintOrb(context, { size, points: dots, t: seconds, activity, rotation, ramp, theme, dotScale: dotScale * pixelRatio, radiusFactor, view, pour })
      }
    })
  }, [variant, sizes, theme, colors])

  return <canvas ref={canvasRef} className={`${styles[variant]}${sizes === 'dockWide' ? ` ${styles.dockWide}` : ''}`} data-variant={variant} aria-hidden="true" />
}
