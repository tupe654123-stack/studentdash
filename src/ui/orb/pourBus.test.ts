import { describe, expect, it, vi } from 'vitest'
import { firePour, fireTap, pourListenerCount, subscribePour, subscribeTap, tapListenerCount } from './pourBus'

describe('pourBus', () => {
  it('tells every subscriber where the tapped icon is', () => {
    const a = vi.fn()
    const b = vi.fn()
    const stopA = subscribePour(a)
    const stopB = subscribePour(b)
    firePour({ x: 120, y: 700 })
    expect(a).toHaveBeenCalledWith({ x: 120, y: 700 })
    expect(b).toHaveBeenCalledWith({ x: 120, y: 700 })
    stopA()
    stopB()
  })

  it('stops telling a subscriber after it unsubscribes, and counts listeners', () => {
    const listener = vi.fn()
    const before = pourListenerCount()
    const stop = subscribePour(listener)
    expect(pourListenerCount()).toBe(before + 1)
    stop()
    expect(pourListenerCount()).toBe(before)
    firePour({ x: 1, y: 2 })
    expect(listener).not.toHaveBeenCalled()
  })

  it('does nothing when nobody listens', () => {
    expect(() => firePour({ x: 1, y: 2 })).not.toThrow()
  })
})

describe('tap bus (a button or any other action was pressed)', () => {
  it('tells every subscriber that a tap happened, and stops after unsubscribe', () => {
    const listener = vi.fn()
    const before = tapListenerCount()
    const stop = subscribeTap(listener)
    expect(tapListenerCount()).toBe(before + 1)
    fireTap()
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    expect(tapListenerCount()).toBe(before)
    fireTap()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('is separate from the pour bus: a tap does not pour and a pour is not a tap', () => {
    const pour = vi.fn()
    const tap = vi.fn()
    const stopPour = subscribePour(pour)
    const stopTap = subscribeTap(tap)
    fireTap()
    expect(pour).not.toHaveBeenCalled()
    firePour({ x: 1, y: 2 })
    expect(tap).toHaveBeenCalledTimes(1)
    stopPour()
    stopTap()
  })
})
