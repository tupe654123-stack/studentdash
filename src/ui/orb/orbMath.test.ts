import { describe, expect, it } from 'vitest'
import { displacement, fibonacciSphere, projectPoint } from './orbMath'

describe('fibonacciSphere', () => {
  const points = fibonacciSphere(560)

  it('makes the requested number of points', () => {
    expect(points).toHaveLength(560)
    expect(fibonacciSphere(1)).toHaveLength(1)
  })

  it('puts every point exactly on the unit sphere', () => {
    for (const p of points) expect(Math.abs(p.x * p.x + p.y * p.y + p.z * p.z - 1)).toBeLessThan(1e-9)
  })

  it('spreads points from the top (y near 1) to the bottom (y near -1) without repeats', () => {
    expect(points[0].y).toBeGreaterThan(0.99)
    expect(points[559].y).toBeLessThan(-0.99)
    expect(new Set(points.map((p) => p.y.toFixed(9))).size).toBe(560)
  })
})

describe('displacement', () => {
  const sample = fibonacciSphere(40)

  it('is a gentle ripple at rest: 1 + 0.05 * sin(3*theta + 5*phi + 1.1*t)', () => {
    for (const p of sample) {
      const t = 2.5
      expect(displacement(p, t, 0)).toBeCloseTo(1 + 0.05 * Math.sin(3 * p.theta + 5 * p.phi + 1.1 * t), 12)
    }
  })

  it('stays within [0.7, 1.35] for any time and any activity', () => {
    for (const activity of [0, 0.25, 0.5, 1]) {
      for (let t = 0; t < 60; t += 0.37) {
        for (const p of sample) {
          const d = displacement(p, t, activity)
          expect(d).toBeGreaterThanOrEqual(0.7)
          expect(d).toBeLessThanOrEqual(1.35)
        }
      }
    }
  })

  it('moves more when the orb is working', () => {
    const swing = (activity: number) =>
      Math.max(...sample.map((p) => Math.abs(displacement(p, 3, activity) - 1)))
    expect(swing(1)).toBeGreaterThan(swing(0) * 2)
  })
})

describe('projectPoint', () => {
  const sample = fibonacciSphere(200)

  it('keeps depth between 0 and 1 and the screen position bounded', () => {
    for (const rotation of [0, 1, 2.5, 6]) {
      for (const radial of [0.7, 1, 1.35]) {
        for (const p of sample) {
          const q = projectPoint(p, radial, rotation)
          expect(q.depth).toBeGreaterThanOrEqual(0)
          expect(q.depth).toBeLessThanOrEqual(1)
          expect(Math.abs(q.x)).toBeLessThan(2.6)
          expect(Math.abs(q.y)).toBeLessThan(2.6)
        }
      }
    }
  })

  it('makes points nearer to the viewer deeper (larger depth) than points behind the sphere', () => {
    const front = projectPoint({ x: 0, y: 0, z: 1, theta: 0, phi: 0 }, 1, 0)
    const back = projectPoint({ x: 0, y: 0, z: -1, theta: 0, phi: 0 }, 1, 0)
    expect(front.depth).toBeGreaterThan(back.depth)
    expect(front.scale).toBeGreaterThan(back.scale)
  })

  it('repeats every full turn of rotation', () => {
    const p = sample[17]
    const a = projectPoint(p, 1.1, 0.8)
    const b = projectPoint(p, 1.1, 0.8 + Math.PI * 2)
    expect(b.x).toBeCloseTo(a.x, 9)
    expect(b.y).toBeCloseTo(a.y, 9)
  })
})
