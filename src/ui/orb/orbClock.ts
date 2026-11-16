// ONE animation loop shared by every orb on screen (saves battery).
//  - it only runs while at least one orb is mounted,
//  - it pauses while the app is hidden (another app, locked phone),
//  - motion "off" never runs it (an orb draws a single still frame),
//  - motion "calm" runs it at half speed and a lower frame rate.
import type { Motion } from '../../domain/types'
import { ORB_TIMING } from './orbTiming'

type Listener = (seconds: number) => void

interface Subscription {
  listener: Listener
  minIntervalMs: number
  lastCallMs: number
}

const subscriptions = new Set<Subscription>()
let motion: Motion = 'full'
let frame: number | null = null
let seconds = 0
let lastFrameMs: number | null = null

function shouldRun(): boolean {
  return subscriptions.size > 0 && motion !== 'off' && !document.hidden
}

function stop(): void {
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
  lastFrameMs = null
}

function schedule(): void {
  if (frame === null && shouldRun()) frame = requestAnimationFrame(tick)
}

function tick(nowMs: number): void {
  frame = null
  if (!shouldRun()) {
    lastFrameMs = null
    return
  }
  // Time since the previous frame, so a pause (hidden app) never makes the animation jump.
  // (A long gap, like the browser stalling for a moment, counts as at most maxStepSeconds: no visible jump.)
  if (lastFrameMs !== null) seconds += Math.min(ORB_TIMING.maxStepSeconds, (nowMs - lastFrameMs) / 1000) * (motion === 'calm' ? 0.5 : 1)
  lastFrameMs = nowMs

  const calmInterval = 1000 / ORB_TIMING.calmFps
  for (const subscription of subscriptions) {
    const interval = Math.max(subscription.minIntervalMs, motion === 'calm' ? calmInterval : 0)
    if (nowMs - subscription.lastCallMs + 1 < interval) continue
    subscription.lastCallMs = nowMs
    subscription.listener(seconds)
  }
  schedule()
}

/** Calls `listener(seconds)` every frame. Returns a function that stops it. */
export function subscribeOrbClock(listener: Listener, options: { fps?: number } = {}): () => void {
  const subscription: Subscription = {
    listener,
    minIntervalMs: options.fps ? 1000 / options.fps : 0,
    lastCallMs: Number.NEGATIVE_INFINITY,
  }
  subscriptions.add(subscription)
  listener(seconds) // draw one frame right away (this is the only frame when motion is off)
  schedule()
  return () => {
    subscriptions.delete(subscription)
    if (subscriptions.size === 0) stop()
  }
}

/** Sets how much the orbs move: "full", "calm" or "off". */
export function setClockMotion(next: Motion): void {
  motion = next
  if (next === 'off') stop()
  else schedule()
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else schedule()
  })
}
