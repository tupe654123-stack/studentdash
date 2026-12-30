import { describe, expect, it } from 'vitest'
import { PICTURE, computeSky } from './computeSky'

const HOURS = Array.from({ length: 24 }, (_, hour) => new Date(Date.UTC(2026, 11, 31, hour)))
const sky = (hour: number, theme: 'light' | 'dark') => computeSky(HOURS[(hour + 22) % 24], theme) // hour in winter clock

/** The colour of a row, as the average over the screen's width. */
function row(pixels: Uint8ClampedArray, y: number): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0]
  for (let x = 0; x < PICTURE.width; x++) for (let c = 0; c < 3; c++) sum[c] += pixels[(y * PICTURE.width + x) * 4 + c] / PICTURE.width
  return sum
}

describe('computeSky', () => {
  it('has a sun by day, a moon and stars by night', () => {
    const noon = sky(12, 'light')
    expect(noon.sun.strength).toBeGreaterThan(0.9)
    expect([noon.moon.opacity, noon.stars]).toEqual([0, 0])
    const night = sky(23, 'dark')
    expect(night.sun.strength).toBe(0)
    expect(night.moon.opacity).toBe(1)
    expect(night.stars).toBe(1)
  })

  it('is blue at noon', () => {
    const [red, , blue] = row(sky(12, 'light').pixels, 30)
    expect(blue).toBeGreaterThan(red + 20)
  })

  it('stays light behind dark text and dark behind light text, all day long', () => {
    for (let hour = 0; hour < 24; hour += 2) {
      const [light, dark] = [sky(hour, 'light').pixels, sky(hour, 'dark').pixels]
      for (let y = 0; y < PICTURE.height; y += 13) {
        expect(Math.min(...row(light, y))).toBeGreaterThan(110)
        expect(Math.max(...row(dark, y))).toBeLessThan(160)
      }
    }
  })

  it('has no hard line: neighbouring rows are always close in colour', () => {
    for (const hour of [6, 7, 12, 16, 17, 18, 23]) {
      for (const theme of ['light', 'dark'] as const) {
        const { pixels } = sky(hour, theme)
        for (let y = 1; y < PICTURE.height; y++) {
          const [before, here] = [row(pixels, y - 1), row(pixels, y)]
          expect(Math.max(...here.map((value, c) => Math.abs(value - before[c])))).toBeLessThan(7)
        }
      }
    }
  })
})
