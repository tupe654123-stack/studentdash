import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setClockMotion, subscribeOrbClock } from './orbClock'
import { ORB_TIMING } from './orbTiming'

/** A fake requestAnimationFrame the test steps by hand. */
function installFakeFrames() {
  let id = 0
  let now = 0
  const queue = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(++id, cb)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
    queue.delete(handle)
  })
  return {
    pending: () => queue.size,
    step(ms: number) {
      now += ms
      const callbacks = [...queue.values()]
      queue.clear()
      callbacks.forEach((cb) => cb(now))
    },
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('orbClock', () => {
  let frames: ReturnType<typeof installFakeFrames>
  const unsubscribers: Array<() => void> = []
  const subscribe = (...args: Parameters<typeof subscribeOrbClock>) => {
    const off = subscribeOrbClock(...args)
    unsubscribers.push(off)
    return off
  }

  beforeEach(() => {
    frames = installFakeFrames()
    setClockMotion('full')
    setHidden(false)
  })
  afterEach(() => {
    unsubscribers.splice(0).forEach((off) => off())
    setClockMotion('full')
    setHidden(false)
    vi.unstubAllGlobals()
  })

  it('starts one frame loop with the first subscriber and stops it with the last', () => {
    expect(frames.pending()).toBe(0)
    const off = subscribe(() => {})
    expect(frames.pending()).toBe(1)
    off()
    expect(frames.pending()).toBe(0)
  })

  it('shares one frame request between subscribers', () => {
    const a = vi.fn()
    const b = vi.fn()
    subscribe(a)
    subscribe(b)
    expect(frames.pending()).toBe(1)
    a.mockClear()
    b.mockClear()
    frames.step(16)
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('reports growing time in seconds', () => {
    const seen: number[] = []
    subscribe((seconds) => seen.push(seconds))
    frames.step(16)
    for (let i = 0; i < 62; i++) frames.step(16) // about one second of normal frames
    expect(seen[seen.length - 1] - seen[1]).toBeGreaterThan(0.9)
  })

  it('draws exactly one still frame and never runs when motion is off', () => {
    setClockMotion('off')
    const cb = vi.fn()
    subscribe(cb)
    expect(cb).toHaveBeenCalledTimes(1)
    expect(frames.pending()).toBe(0)
    frames.step(500)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('stops a running loop when motion becomes off and resumes when it comes back', () => {
    subscribe(() => {})
    expect(frames.pending()).toBe(1)
    setClockMotion('off')
    expect(frames.pending()).toBe(0)
    setClockMotion('full')
    expect(frames.pending()).toBe(1)
  })

  it('calm motion calls back less often than full motion', () => {
    const run = (motion: 'full' | 'calm') => {
      setClockMotion(motion)
      const cb = vi.fn()
      const off = subscribeOrbClock(cb)
      cb.mockClear()
      for (let i = 0; i < 10; i++) frames.step(16)
      off()
      return cb.mock.calls.length
    }
    const full = run('full')
    const calm = run('calm')
    expect(full).toBe(10)
    expect(calm).toBeLessThanOrEqual(5)
    expect(calm).toBeGreaterThan(0)
  })

  it('pauses while the page is hidden and resumes when it is visible again', () => {
    subscribe(() => {})
    setHidden(true)
    expect(frames.pending()).toBe(0)
    setHidden(false)
    expect(frames.pending()).toBe(1)
  })

  it('turns a slow frame into a small slowdown, not a jump: one hiccup never moves the animation more than a few frames', () => {
    const times: number[] = []
    subscribe((seconds) => times.push(seconds))
    frames.step(16)
    frames.step(16)
    const before = times[times.length - 1]
    frames.step(400) // the browser stalled for 0.4 s
    const jump = times[times.length - 1] - before
    expect(jump).toBeGreaterThan(0)
    expect(jump).toBeLessThanOrEqual(ORB_TIMING.maxStepSeconds + 1e-9)
  })
})
