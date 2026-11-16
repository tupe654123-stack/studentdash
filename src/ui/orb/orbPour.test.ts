import { describe, expect, it } from 'vitest'
import { POUR_ARRIVE_SECONDS, POUR_TIMING, POUR_TOTAL_SECONDS, pourFlash, pourPosition } from './orbPour'

const START = { x: 10, y: -8 }
const TARGET = { targetX: 108, targetY: 75 }
const at = (elapsed: number, h: number, start = START) => pourPosition({ ...start, ...TARGET, h, elapsed })
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('pourPosition', () => {
  it('starts exactly where the dot is, so nothing jumps when the tap happens', () => {
    for (const h of [0, 0.3, 0.7, 1]) {
      const p = at(0, h)
      expect(p.x).toBeCloseTo(START.x, 9)
      expect(p.y).toBeCloseTo(START.y, 9)
    }
  })

  it('ends exactly where the dot started, with normal size and no glow', () => {
    for (const h of [0, 0.3, 0.7, 1]) {
      const p = at(POUR_TOTAL_SECONDS, h)
      expect(p.x).toBe(START.x)
      expect(p.y).toBe(START.y)
      expect(p.scale).toBe(1)
      expect(p.fade).toBe(1)
      expect(p.glow).toBe(0)
    }
  })

  it('lets every dot vanish into the icon: nothing stays visible there as a concentrated point', () => {
    const landed = POUR_TIMING.departStagger + POUR_TIMING.travel + 0.05 // everyone has landed, nobody is back yet
    for (let h = 0; h <= 1; h += 0.1) {
      expect(at(landed, h).fade).toBeLessThan(0.05)
      expect(at(landed + 0.04, h).fade).toBeLessThan(0.05)
    }
  })

  it('lets dots leave one after another (the stream), not all at the same moment', () => {
    const early = at(0.08, 0.0)
    const late = at(0.08, 1.0)
    expect(distance(early, START)).toBeGreaterThan(distance(late, START))
  })

  it('leaves no sparkle behind: from the end of its flight until the orb is reborn a dot is completely invisible', () => {
    const { departStagger, travel, hold, returnStagger } = POUR_TIMING
    for (let h = 0; h <= 1; h += 0.05) {
      const goneFrom = h * departStagger + 0.9 * travel
      const returnStart = departStagger + travel + hold + (1 - h) * returnStagger
      for (let e = goneFrom; e < returnStart; e += 0.01) {
        const p = at(e, h)
        expect(p.fade).toBe(0)
        expect(p.scale).toBeCloseTo(0.1, 9)
      }
    }
  })

  it('shrinks and fades the dots as they reach the icon, so they are absorbed by it', () => {
    const approaching = at(POUR_ARRIVE_SECONDS - 0.25, 0.5)
    const landed = at(POUR_ARRIVE_SECONDS + 0.3, 0.5)
    expect(approaching.fade).toBeGreaterThan(landed.fade)
    expect(landed.scale).toBeLessThan(0.2)
    expect(landed.fade).toBeLessThan(0.05)
  })

  it('brings the orb back by condensing: each dot starts in a wide cloud around its place and gathers into it', () => {
    const { departStagger, travel, hold, returnStagger } = POUR_TIMING
    for (const h of [0.1, 0.5, 0.9]) {
      const returnStart = departStagger + travel + hold + (1 - h) * returnStagger
      const justStarted = at(returnStart + 0.02, h)
      const farFromHome = distance(justStarted, START)
      expect(farFromHome).toBeGreaterThan(15) // in the cloud, not yet in its place
      expect(farFromHome).toBeLessThan(60)
      expect(justStarted.fade).toBeLessThan(0.3) // and still faint
      const halfway = at(returnStart + POUR_TIMING.returnTravel / 2, h)
      expect(distance(halfway, START)).toBeLessThan(farFromHome) // gathering in
      const done = at(returnStart + POUR_TIMING.returnTravel + 0.01, h)
      expect(distance(done, START)).toBeLessThan(0.001)
      expect(done.fade).toBe(1)
    }
  })

  it('makes the cloud twice as wide on a screen with twice the pixels (the unit)', () => {
    const { departStagger, travel, hold, returnStagger } = POUR_TIMING
    const returnStart = departStagger + travel + hold + 0.5 * returnStagger
    const one = pourPosition({ ...START, ...TARGET, h: 0.5, elapsed: returnStart + 0.02, unit: 1 })
    const two = pourPosition({ ...START, ...TARGET, h: 0.5, elapsed: returnStart + 0.02, unit: 2 })
    expect(distance(two, START)).toBeGreaterThan(distance(one, START) * 1.8)
  })

  it('always gives finite numbers and keeps every dot inside a 340x210 canvas around the orb', () => {
    for (let elapsed = 0; elapsed <= POUR_TOTAL_SECONDS + 0.5; elapsed += 0.037) {
      for (let h = 0; h <= 1; h += 0.125) {
        for (const start of [START, { x: -33, y: 33 }, { x: 0, y: 0 }]) {
          const p = at(elapsed, h, start)
          expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.scale) && Number.isFinite(p.glow)).toBe(true)
          expect(Math.abs(p.x)).toBeLessThanOrEqual(170 - 6)
          expect(Math.abs(p.y)).toBeLessThanOrEqual(105 - 6)
        }
      }
    }
  })

  it('takes a visible amount of time overall (slow enough to see, not a blink)', () => {
    expect(POUR_TOTAL_SECONDS).toBeGreaterThan(1.5)
    expect(POUR_TOTAL_SECONDS).toBeLessThan(3)
  })
})

describe('pourFlash', () => {
  it('peaks when the dots land and is gone before and after', () => {
    expect(pourFlash(POUR_ARRIVE_SECONDS)).toBeGreaterThan(0.95)
    expect(pourFlash(0)).toBeLessThan(0.05)
    expect(pourFlash(POUR_TOTAL_SECONDS)).toBeLessThan(0.05)
  })
})
