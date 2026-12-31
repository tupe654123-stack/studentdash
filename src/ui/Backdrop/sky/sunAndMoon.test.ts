import { describe, expect, it } from 'vitest'
import { moonAt, sunAt } from './sunAndMoon'

const at = (iso: string) => sunAt(new Date(iso))

describe('sunAt', () => {
  it('knows sunrise and sunset in Israel to a few minutes, in winter clock', () => {
    const winter = at('2026-12-21T10:00:00+02:00')
    expect(winter.sunrise).toBeCloseTo(6.63, 0) // about 06:35
    expect(winter.sunset).toBeCloseTo(16.67, 0) // about 16:40
    const summer = at('2026-06-21T10:00:00+03:00')
    expect(summer.sunset - summer.sunrise).toBeGreaterThan(13.8)
  })

  it('is high at noon, on the horizon at sunset and below it at night', () => {
    expect(at('2026-12-31T11:45:00+02:00').height).toBeGreaterThan(30)
    expect(Math.abs(at('2026-12-31T16:43:00+02:00').height)).toBeLessThan(3)
    expect(at('2026-12-31T23:00:00+02:00').height).toBeLessThan(-40)
  })

  it('does not jump when the clock moves to summer time', () => {
    expect(at('2026-03-27T03:30:00+03:00').hour).toBeCloseTo(at('2026-03-27T00:30:00Z').hour, 5)
  })
})

describe('moonAt', () => {
  const lightAt = (time: string) => moonAt(at(`2026-12-31T${time}:00+02:00`)).light

  it('is there only at night', () => {
    expect(lightAt('12:00')).toBe(0)
    expect(lightAt('22:00')).toBe(1)
    expect(lightAt('03:00')).toBe(1)
    expect(lightAt('09:00')).toBe(0)
  })

  it('climbs in the evening', () => {
    const early = moonAt(at('2026-12-31T17:00:00+02:00'))
    const late = moonAt(at('2026-12-31T21:00:00+02:00'))
    expect(late.y).toBeLessThan(early.y)
  })
})
