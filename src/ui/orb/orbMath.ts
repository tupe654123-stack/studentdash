// The maths behind the particle sphere. Pure functions: time and rotation are passed in.

export interface SpherePoint {
  x: number
  y: number
  z: number
  /** Angle around the sphere (used to make the surface ripple). */
  theta: number
  /** Angle from the pole (same). */
  phi: number
  /** A repeatable pseudo-random number in [0, 1) for this dot, to vary dots from one another in animations. */
  seed: number
}

export interface ProjectedPoint {
  /** Screen position, 0 is the centre, about -2..2 (multiply by the orb radius). */
  x: number
  y: number
  /** 0 = far side, 1 = nearest the viewer. Used for brightness and dot size. */
  depth: number
  /** Perspective scale: points nearer to the viewer are drawn bigger. */
  scale: number
}

import { ORB_SHAPE, ORB_TIMING } from './orbTiming'

const GOLDEN_ANGLE = 2.399963
/** The sphere is tilted a little so we see its top. */
const TILT = 0.45
const PERSPECTIVE = 0.3

/** `count` points spread evenly over a sphere of radius 1 (a Fibonacci spiral). */
export function fibonacciSphere(count: number): SpherePoint[] {
  const points: SpherePoint[] = []
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count
    const ring = Math.sqrt(1 - y * y)
    const theta = i * GOLDEN_ANGLE
    const noise = Math.sin(i * 12.9898) * 43758.5453
    points.push({ x: Math.cos(theta) * ring, y, z: Math.sin(theta) * ring, theta, phi: Math.acos(y), seed: noise - Math.floor(noise) })
  }
  return points
}

/**
 * How far from the centre a point sits: 1 is the plain sphere. At rest the surface ripples gently; the busier the
 * orb (activity 0..1) the more it blooms and ripples (amounts in ORB_SHAPE). There is no fast "shake": neighbouring
 * dots always move together smoothly, so the orb never twitches.
 */
export function displacement(point: SpherePoint, t: number, activity: number): number {
  const ripple =
    (ORB_SHAPE.rippleRest + ORB_SHAPE.rippleWork * activity) * Math.sin(3 * point.theta + 5 * point.phi + t * (1.1 + 1.4 * activity))
  return 1 + ORB_SHAPE.bloom * activity + ripple
}

/** What the orb's "open" amount heads for: closed when idle, open when working, and calm while the dots pour to an icon. */
export function activityTarget(busy: boolean, pouring: boolean): number {
  if (!busy) return 0
  return pouring ? ORB_SHAPE.pourActivity : 1
}

/**
 * One animation step of the orb's "open/closed" amount (0..1) towards its target, after `seconds`.
 * It opens quickly and closes slowly, and takes the same real time at any frame rate (60 or 120 Hz).
 */
export function easeActivity(current: number, target: number, seconds: number): number {
  const timeConstant = target > current ? ORB_TIMING.openSeconds : ORB_TIMING.closeSeconds
  return current + (target - current) * (1 - Math.exp(-seconds / timeConstant))
}

/** Turns a 3D point (scaled by `radial`) into a flat screen position after rotating the sphere by `rotation` radians. */
export function projectPoint(point: SpherePoint, radial: number, rotation: number): ProjectedPoint {
  const x = point.x * radial
  const y = point.y * radial
  const z = point.z * radial

  const cosY = Math.cos(rotation)
  const sinY = Math.sin(rotation)
  const turnedX = x * cosY + z * sinY
  const turnedZ = -x * sinY + z * cosY

  const cosX = Math.cos(TILT)
  const sinX = Math.sin(TILT)
  const tiltedY = y * cosX - turnedZ * sinX
  const tiltedZ = y * sinX + turnedZ * cosX

  const scale = 1 / (1 - tiltedZ * PERSPECTIVE)
  const depth = Math.min(1, Math.max(0, (tiltedZ + 1) / 2))
  return { x: turnedX * scale, y: tiltedY * scale, depth, scale }
}
