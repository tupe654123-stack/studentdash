import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { WIDE_LAYOUT_QUERY } from '../../hooks/useLayout'
import { pourListenerCount, tapListenerCount } from './pourBus'
import { ThinkingOrb } from './ThinkingOrb'

function installFakeFrames() {
  let id = 0
  const queue = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(++id, cb)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => queue.delete(handle))
  return { pending: () => queue.size }
}

describe('ThinkingOrb', () => {
  let frames: ReturnType<typeof installFakeFrames>
  beforeEach(() => {
    frames = installFakeFrames()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('draws on one canvas that screen readers ignore', () => {
    const { container } = renderScreen(<ThinkingOrb variant="dock" reactive />, { now: d(2026, 11, 16, 8, 0) })
    const canvases = container.querySelectorAll('canvas')
    expect(canvases).toHaveLength(1)
    expect(canvases[0]).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('runs the shared clock while mounted and stops it when unmounted (no leaked loop)', () => {
    const { unmount } = renderScreen(<ThinkingOrb variant="backdrop" reactive={false} />, {
      now: d(2026, 11, 16, 8, 0),
      preferences: { motion: 'full' },
    })
    expect(frames.pending()).toBe(1)
    unmount()
    expect(frames.pending()).toBe(0)
  })

  it('does not run any frame when the saved motion is off', () => {
    renderScreen(<ThinkingOrb variant="dock" reactive />, {
      now: d(2026, 11, 16, 8, 0),
      preferences: { motion: 'off' },
    })
    expect(frames.pending()).toBe(0)
  })

  it('marks the variant so CSS can size it', () => {
    const { container } = renderScreen(<ThinkingOrb variant="backdrop" reactive={false} />, { now: d(2026, 11, 16, 8, 0) })
    expect(container.querySelector('canvas')).toHaveAttribute('data-variant', 'backdrop')
  })

  it('the small dock orb listens for taps on the navigation, and stops when it goes away', () => {
    const before = pourListenerCount()
    const { unmount } = renderScreen(<ThinkingOrb variant="dock" reactive />, {
      now: d(2026, 11, 16, 8, 0),
      preferences: { motion: 'full' },
    })
    expect(pourListenerCount()).toBe(before + 1)
    unmount()
    expect(pourListenerCount()).toBe(before)
  })

  it('the big background orb never reacts to taps on the navigation', () => {
    const before = pourListenerCount()
    renderScreen(<ThinkingOrb variant="backdrop" reactive={false} />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'full' } })
    expect(pourListenerCount()).toBe(before)
  })

  it('no pour listener when motion is off', () => {
    const before = pourListenerCount()
    renderScreen(<ThinkingOrb variant="dock" reactive />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'off' } })
    expect(pourListenerCount()).toBe(before)
  })

  it('the small dock orb also listens for taps (to breathe), the big background orb does not, and nothing is left behind', () => {
    const before = tapListenerCount()
    const dock = renderScreen(<ThinkingOrb variant="dock" reactive />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'full' } })
    expect(tapListenerCount()).toBe(before + 1)
    dock.unmount()
    expect(tapListenerCount()).toBe(before)
    renderScreen(<ThinkingOrb variant="backdrop" reactive={false} />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'full' } })
    expect(tapListenerCount()).toBe(before)
  })

  describe('canvas size follows the layout', () => {
    const setWide = (wide: boolean) =>
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => ({
          media: query,
          matches: query === WIDE_LAYOUT_QUERY ? wide : false,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      })
    afterEach(() => Reflect.deleteProperty(window, 'matchMedia'))

    it('on a phone the dock canvas is wide and short (the nav icons are beside and below the orb)', () => {
      setWide(false)
      const { container } = renderScreen(<ThinkingOrb variant="dock" reactive />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'full' } })
      const canvas = container.querySelector('canvas')
      expect([canvas?.width, canvas?.height]).toEqual([340, 210])
    })

    it('on a tablet the dock canvas is narrow and tall (the icons of the rail are in a column above the orb)', () => {
      setWide(true)
      const { container } = renderScreen(<ThinkingOrb variant="dock" reactive />, { now: d(2026, 11, 16, 8, 0), preferences: { motion: 'full' } })
      const canvas = container.querySelector('canvas')
      expect([canvas?.width, canvas?.height]).toEqual([260, 640])
    })
  })
})
