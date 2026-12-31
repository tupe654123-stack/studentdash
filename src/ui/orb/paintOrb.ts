// Draws the particle sphere on a canvas. Dark theme: dots add light to each other (glow).
// Light theme: soft darker dots, because adding light to a light background would vanish.
import type { Palette } from '../../domain/backgrounds'
import type { Theme } from '../../domain/theme'
import { displacement, projectPoint, type SpherePoint } from './orbMath'
import { pourFlash, pourPosition } from './orbPour'

/** 64 colours from the palette's first colour, through the second, to the third, as "r,g,b" text. */
export type OrbRamp = string[]

const RAMP_STEPS = 64
const LIGHT_INK = [22, 26, 48]

function rgb(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

function between(a: number[], b: number[], t: number): number[] {
  return a.map((value, index) => value + (b[index] - value) * t)
}

export function buildRamp(colors: Palette, theme: Theme): OrbRamp {
  const [first, second, third] = colors.map(rgb)
  const ramp: OrbRamp = []
  for (let i = 0; i < RAMP_STEPS; i++) {
    const t = i / (RAMP_STEPS - 1)
    let color = t < 0.5 ? between(first, second, t * 2) : between(second, third, (t - 0.5) * 2)
    if (theme === 'light') color = color.map((value, index) => value * 0.72 + LIGHT_INK[index] * 0.28)
    ramp.push(color.map(Math.round).join(','))
  }
  return ramp
}

export interface PaintArgs {
  /** Canvas width and height in pixels. */
  size: number
  points: SpherePoint[]
  /** Seconds, for the ripples. */
  t: number
  /** 0 = calm, 1 = busy. */
  activity: number
  /** Rotation in radians (accumulated by the caller so speed changes never make it jump). */
  rotation: number
  ramp: OrbRamp
  theme: Theme
  /** Base dot size in canvas pixels. */
  dotScale: number
  /** The resting sphere's radius as a fraction of `size` (default 0.36). Leave room for it to open up. */
  radiusFactor?: number
  /** The canvas size when it is not a square of `size` (the dock canvas is wide, so the orb can pour to the nav icons). */
  view?: { width: number; height: number }
  /** While the orb pours towards a nav icon: the icon's place relative to the orb centre, in canvas pixels. */
  pour?: { targetX: number; targetY: number; elapsed: number; unit?: number }
}

export function paintOrb(ctx: CanvasRenderingContext2D, args: PaintArgs): void {
  const { size, points, t, activity, rotation, ramp, theme, dotScale, radiusFactor = 0.36, view = { width: size, height: size }, pour } = args
  const light = theme === 'light'
  const centreX = view.width / 2
  const centreY = view.height / 2
  const radius = size * radiusFactor

  ctx.clearRect(0, 0, view.width, view.height)
  ctx.globalCompositeOperation = light ? 'source-over' : 'lighter'

  const glow = ctx.createRadialGradient(centreX, centreY, 0, centreX, centreY, radius * 1.4)
  glow.addColorStop(0, `rgba(${ramp[25]},${(light ? 0.16 : 0.18) + 0.2 * activity})`)
  glow.addColorStop(1, `rgba(${ramp[25]},0)`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, view.width, view.height)
  if (pour) paintSplash(ctx, ramp, centreX + pour.targetX, centreY + pour.targetY, radius, pourFlash(pour.elapsed))

  for (const point of points) {
    const q = projectPoint(point, displacement(point, t, activity), rotation)
    const color = ramp[Math.min(RAMP_STEPS - 1, Math.floor(((point.y + 1) / 2) * RAMP_STEPS))]
    let x = q.x * radius
    let y = q.y * radius
    let sizeScale = 1
    let fade = 1
    let glow = 0
    if (pour) {
      const moved = pourPosition({ x, y, targetX: pour.targetX, targetY: pour.targetY, h: point.seed, elapsed: pour.elapsed, unit: pour.unit })
      ;({ x, y, scale: sizeScale, fade, glow } = moved)
      if (fade < 0.01) continue // absorbed by the icon: not drawn at all
    }
    const alpha = Math.min(1, ((light ? 0.3 : 0.25) + (light ? 0.6 : 0.75) * q.depth + 0.3 * glow) * fade)
    ctx.fillStyle = `rgba(${color},${alpha})`
    ctx.beginPath()
    ctx.arc(centreX + x, centreY + y, (0.7 + 1.7 * q.depth) * dotScale * q.scale * sizeScale, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A soft flash at the icon when the dots land. */
function paintSplash(ctx: CanvasRenderingContext2D, ramp: OrbRamp, x: number, y: number, radius: number, flash: number): void {
  if (flash < 0.02) return
  const splash = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.9)
  splash.addColorStop(0, `rgba(${ramp[40]},${0.55 * flash})`)
  splash.addColorStop(1, `rgba(${ramp[40]},0)`)
  ctx.fillStyle = splash
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}
