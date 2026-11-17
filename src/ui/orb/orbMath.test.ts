import { describe, expect, it } from 'vitest'
import { breathAmount, breathPhaseFor, displacement, easeActivity, fibonacciSphere, projectPoint } from './orbMath'
import { ORB_SHAPE } from './orbTiming'

describe('fibonacciSphere', () => {
  const points = fibonacciSphere(560)

  it('makes the requested number of points', () => {
    expect(points).toHaveLength(560)
    expect(fibonacciSphere(1)).toHaveLength(1)
  })

  it('gives every point a repeatable "seed" between 0 and 1 (used to vary the dots in animations)', () => {
    for (const p of points) {
      expect(p.seed).toBeGreaterThanOrEqual(0)
      expect(p.seed).toBeLessThan(1)
    }
    expect(fibonacciSphere(560).map((p) => p.seed)).toEqual(points.map((p) => p.seed))
    expect(new Set(points.map((p) => p.seed.toFixed(6))).size).toBeGreaterThan(540)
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

  it('stays within [0.7, 1.5] for any time and any activity', () => {
    for (const activity of [0, 0.25, 0.5, 1]) {
      for (let t = 0; t < 60; t += 0.37) {
        for (const p of sample) {
          const d = displacement(p, t, activity)
          expect(d).toBeGreaterThanOrEqual(0.7)
          expect(d).toBeLessThanOrEqual(1.5)
        }
      }
    }
  })

  it('opens up: a working orb is clearly bigger on average than a resting one (the "bloom")', () => {
    const mean = (activity: number) =>
      sample.reduce((sum, p) => sum + displacement(p, 3, activity), 0) / sample.length
    expect(mean(1) - mean(0)).toBeGreaterThan(ORB_SHAPE.bloom * 0.7)
  })

  it('has no high-frequency twitch: while breathing it only grows, and the ripple stays within the gentle resting amplitude', () => {
    for (let t = 0; t < 30; t += 0.41) {
      for (const p of sample) {
        const ripple = displacement(p, t, 1) - 1 - ORB_SHAPE.bloom
        expect(Math.abs(ripple)).toBeLessThanOrEqual(ORB_SHAPE.rippleRest + 1e-9)
      }
    }
  })

  it('breathes without rippling harder: the only thing that changes with the open amount is the size', () => {
    for (const activity of [0.2, 0.6, 1]) {
      for (const p of sample) {
        expect(displacement(p, 2.7, activity) - displacement(p, 2.7, 0)).toBeCloseTo(ORB_SHAPE.bloom * activity, 9)
      }
    }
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
    const front = projectPoint({ x: 0, y: 0, z: 1, theta: 0, phi: 0, seed: 0 }, 1, 0)
    const back = projectPoint({ x: 0, y: 0, z: -1, theta: 0, phi: 0, seed: 0 }, 1, 0)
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

describe('easeActivity', () => {
  it('moves towards the target without overshooting', () => {
    let value = 0
    for (let i = 0; i < 200; i++) {
      value = easeActivity(value, 1, 1 / 60)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
    }
    expect(value).toBeGreaterThan(0.99)
  })

  it('takes the same time at 60 Hz and 120 Hz (frame-rate independent)', () => {
    let at60 = 0
    for (let i = 0; i < 30; i++) at60 = easeActivity(at60, 1, 1 / 60)
    let at120 = 0
    for (let i = 0; i < 60; i++) at120 = easeActivity(at120, 1, 1 / 120)
    expect(at120).toBeCloseTo(at60, 6)
  })

  it('opens faster than it closes, so the opening is quick and the settling is slow', () => {
    const opened = easeActivity(0, 1, 0.3)
    const closed = 1 - easeActivity(1, 0, 0.3)
    expect(opened).toBeGreaterThan(closed)
  })

  it('does not move when no time has passed', () => {
    expect(easeActivity(0.4, 1, 0)).toBe(0.4)
  })

  it('takes visible time: after a quarter second a busy orb is not yet fully open, and it needs about a second to settle shut', () => {
    expect(easeActivity(0, 1, 0.25)).toBeLessThan(0.7)
    let value = 1
    for (let i = 0; i < 60; i++) value = easeActivity(value, 0, 1 / 60)
    expect(value).toBeGreaterThan(0.05)
  })
})

describe('breathAmount', () => {
  it('is closed at the start, fully open half way, and closed again at the end of one breath', () => {
    expect(breathAmount(0, 2)).toBeCloseTo(0, 9)
    expect(breathAmount(1, 2)).toBeCloseTo(1, 9)
    expect(breathAmount(2, 2)).toBeCloseTo(0, 9)
  })

  it('is smooth and symmetric: breathing in takes as long as breathing out', () => {
    expect(breathAmount(0.5, 2)).toBeCloseTo(breathAmount(1.5, 2), 9)
  })

  it('keeps breathing: the next breath is the same as the first', () => {
    expect(breathAmount(3, 2)).toBeCloseTo(breathAmount(1, 2), 9)
  })
})

describe('breathPhaseFor', () => {
  it('finds the moment of the breath-in when the orb is already this open, so a new breath continues without a jump', () => {
    for (const open of [0, 0.2, 0.5, 0.8, 1]) {
      expect(breathAmount(breathPhaseFor(open, 2), 2)).toBeCloseTo(open, 6)
    }
  })

  it('is always on the breath-in half (before the middle of the breath)', () => {
    for (const open of [0.1, 0.6, 0.95]) expect(breathPhaseFor(open, 2)).toBeLessThanOrEqual(1)
  })
})
