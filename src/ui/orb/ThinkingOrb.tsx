import { useEffect, useRef } from 'react'
import { useActivity } from '../../hooks/useActivity'
import { useAppearance } from '../../hooks/useAppearance'
import { easeActivity, fibonacciSphere } from './orbMath'
import { subscribeOrbClock, setClockMotion } from './orbClock'
import { paintOrb, buildRamp } from './paintOrb'
import { ORB_TIMING } from './orbTiming'
import styles from './ThinkingOrb.module.css'

/** Size on screen (CSS pixels), number of dots and dot size for each place the orb is used. */
const VARIANTS = {
  backdrop: { cssSize: 190, dots: fibonacciSphere(560), dotScale: 1.9, radiusFactor: 0.36 },
  // The dock orb opens up (grows) while working, so its sphere is smaller inside a bigger canvas: nothing gets cut off.
  dock: { cssSize: 108, dots: fibonacciSphere(150), dotScale: 1.5, radiusFactor: 0.3 },
} as const

interface ThinkingOrbProps {
  variant: keyof typeof VARIANTS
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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const busy = useBusy(reactive)
  const busyRef = useRef(busy)

  useEffect(() => {
    busyRef.current = busy
  }, [busy])

  useEffect(() => {
    setClockMotion(motion)
  }, [motion])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { cssSize, dots, dotScale, radiusFactor } = VARIANTS[variant]
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
    const size = Math.round(cssSize * pixelRatio)
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    const ramp = buildRamp(colors, theme)

    let activity = 0
    let rotation = 0
    let lastSeconds: number | null = null
    return subscribeOrbClock((seconds) => {
      const elapsed = lastSeconds === null ? 0 : Math.max(0, seconds - lastSeconds)
      lastSeconds = seconds
      activity = easeActivity(activity, busyRef.current ? 1 : 0, elapsed)
      rotation += elapsed * (ORB_TIMING.idleSpin + (ORB_TIMING.workSpin - ORB_TIMING.idleSpin) * activity)
      if (context) {
        paintOrb(context, { size, points: dots, t: seconds, activity, rotation, ramp, theme, dotScale: dotScale * pixelRatio, radiusFactor })
      }
    })
  }, [variant, theme, colors])

  return <canvas ref={canvasRef} className={styles[variant]} data-variant={variant} aria-hidden="true" />
}
