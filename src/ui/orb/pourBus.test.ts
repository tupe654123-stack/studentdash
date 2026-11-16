import { describe, expect, it, vi } from 'vitest'
import { firePour, pourListenerCount, subscribePour } from './pourBus'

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
