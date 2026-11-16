import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppDataProvider } from '../data/store'
import type { Motion } from '../domain/types'
import { storageWith } from '../testing/storageWith'
import { AppearanceProvider } from './useAppearance'
import { useCountUp } from './useCountUp'

function wrapperFor(motion: Motion) {
  const storage = storageWith((data) => ({ ...data, preferences: { ...data.preferences, motion } }))
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AppDataProvider storage={storage}>
        <AppearanceProvider>{children}</AppearanceProvider>
      </AppDataProvider>
    )
  }
}

describe('useCountUp', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts from 0 up to the target', () => {
    const { result } = renderHook(() => useCountUp(84), { wrapper: wrapperFor('full') })
    expect(result.current).toBe(0)
    act(() => vi.advanceTimersByTime(500))
    expect(result.current).toBeGreaterThan(0)
    expect(result.current).toBeLessThan(84)
    act(() => vi.advanceTimersByTime(700))
    expect(result.current).toBe(84)
  })

  it('starts fast and ends gently (ease out): more than half done at half the time', () => {
    const { result } = renderHook(() => useCountUp(100, { ms: 1000 }), { wrapper: wrapperFor('full') })
    act(() => vi.advanceTimersByTime(500))
    expect(result.current).toBeGreaterThan(50)
  })

  it('shows the target at once when motion is off', () => {
    const { result } = renderHook(() => useCountUp(84), { wrapper: wrapperFor('off') })
    expect(result.current).toBe(84)
  })

  it('finishes in half the time in calm motion', () => {
    const { result } = renderHook(() => useCountUp(84), { wrapper: wrapperFor('calm') })
    act(() => vi.advanceTimersByTime(600))
    expect(result.current).toBe(84)
  })

  it('waits for the delay before it starts', () => {
    const { result } = renderHook(() => useCountUp(50, { delayMs: 300 }), { wrapper: wrapperFor('full') })
    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe(0)
    act(() => vi.advanceTimersByTime(1400))
    expect(result.current).toBe(50)
  })

  it('moves from the value it shows to a new target, never back through zero', () => {
    const { result, rerender } = renderHook(({ target }) => useCountUp(target), {
      wrapper: wrapperFor('full'),
      initialProps: { target: 10 },
    })
    act(() => vi.advanceTimersByTime(1200))
    expect(result.current).toBe(10)
    rerender({ target: 90 })
    act(() => vi.advanceTimersByTime(20))
    expect(result.current).toBeGreaterThanOrEqual(10)
    act(() => vi.advanceTimersByTime(1200))
    expect(result.current).toBe(90)
  })

  it('a one-minute tick (target 24 -> 23) never drops the shown value to zero', () => {
    const { result, rerender } = renderHook(({ target }) => useCountUp(target), {
      wrapper: wrapperFor('full'),
      initialProps: { target: 24 },
    })
    act(() => vi.advanceTimersByTime(1200))
    rerender({ target: 23 })
    for (let i = 0; i < 20; i++) {
      act(() => vi.advanceTimersByTime(16))
      expect(result.current).toBeGreaterThanOrEqual(23)
    }
  })

  it('does not animate when used outside the providers (treated as motion off)', () => {
    const { result } = renderHook(() => useCountUp(84))
    expect(result.current).toBe(84)
  })
})
