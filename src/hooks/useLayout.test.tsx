import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { WIDE_LAYOUT_QUERY, useWideLayout } from './useLayout'

/** A fake window.matchMedia the test can flip, notifying listeners like a real device rotation does. */
function mockWide(initial: boolean) {
  let wide = initial
  const listeners = new Set<() => void>()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      media: query,
      get matches() {
        return query === WIDE_LAYOUT_QUERY ? wide : false
      },
      addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
    }),
  })
  return {
    set(next: boolean) {
      wide = next
      listeners.forEach((cb) => cb())
    },
  }
}

describe('useWideLayout', () => {
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'))

  it('is true on a tablet-sized screen and false on a phone', () => {
    mockWide(true)
    expect(renderHook(() => useWideLayout()).result.current).toBe(true)
    mockWide(false)
    expect(renderHook(() => useWideLayout()).result.current).toBe(false)
  })

  it('follows a rotation live, without a reload', () => {
    const media = mockWide(false)
    const { result } = renderHook(() => useWideLayout())
    expect(result.current).toBe(false)
    act(() => media.set(true))
    expect(result.current).toBe(true)
  })

  it('needs both enough width AND enough height, so a phone turned sideways keeps the phone layout', () => {
    expect(WIDE_LAYOUT_QUERY).toContain('min-width')
    expect(WIDE_LAYOUT_QUERY).toContain('min-height')
  })

  it('is false when the browser has no matchMedia', () => {
    expect(renderHook(() => useWideLayout()).result.current).toBe(false)
  })
})
