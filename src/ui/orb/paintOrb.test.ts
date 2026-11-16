import { describe, expect, it } from 'vitest'
import { fibonacciSphere } from './orbMath'
import { buildRamp, paintOrb } from './paintOrb'

/** A canvas context that only records where each dot was drawn. */
function recordingContext() {
  const dots: Array<{ x: number; y: number; r: number }> = []
  const gradient = { addColorStop: () => {} }
  const context = {
    clearRect: () => {},
    createRadialGradient: () => gradient,
    fillRect: () => {},
    beginPath: () => {},
    fill: () => {},
    arc: (x: number, y: number, r: number) => dots.push({ x, y, r }),
    set fillStyle(_value: unknown) {},
    set globalCompositeOperation(_value: unknown) {},
  } as unknown as CanvasRenderingContext2D
  return { context, dots }
}

describe('paintOrb', () => {
  const ramp = buildRamp(['#5b8cff', '#7a5cff', '#22d3ee'], 'dark')
  const points = fibonacciSphere(150)

  it('keeps every dot of a fully open orb inside the canvas (nothing is cut off at the edges)', () => {
    const size = 108 * 2
    for (let rotation = 0; rotation < 6.3; rotation += 0.7) {
      for (let t = 0; t < 8; t += 1.3) {
        const { context, dots } = recordingContext()
        paintOrb(context, { size, points, t, activity: 1, rotation, ramp, theme: 'dark', dotScale: 3, radiusFactor: 0.3 })
        for (const dot of dots) {
          expect(dot.x - dot.r).toBeGreaterThanOrEqual(0)
          expect(dot.x + dot.r).toBeLessThanOrEqual(size)
          expect(dot.y - dot.r).toBeGreaterThanOrEqual(0)
          expect(dot.y + dot.r).toBeLessThanOrEqual(size)
        }
      }
    }
  })

  it('draws a bigger orb when it is open than when it rests', () => {
    const extent = (activity: number) => {
      const { context, dots } = recordingContext()
      paintOrb(context, { size: 216, points, t: 2, activity, rotation: 1, ramp, theme: 'dark', dotScale: 3, radiusFactor: 0.3 })
      return Math.max(...dots.map((dot) => Math.hypot(dot.x - 108, dot.y - 108)))
    }
    expect(extent(1)).toBeGreaterThan(extent(0) * 1.08)
  })
})
