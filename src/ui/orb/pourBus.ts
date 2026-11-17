// A tiny message board between the navigation and the dock orb: "the user tapped an icon, it is HERE on the screen".
// The nav calls firePour(); the small dock orb listens and pours towards that spot. Nothing else reacts.
export interface PourTarget {
  /** The icon's centre, in screen (client) pixels. */
  x: number
  y: number
}

type Listener = (target: PourTarget) => void

const listeners = new Set<Listener>()

/** Listen for taps on the navigation. Returns the function that stops listening. */
export function subscribePour(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function firePour(target: PourTarget): void {
  listeners.forEach((listener) => listener(target))
}

/** How many listeners there are (used by tests to check nothing is left behind). */
export function pourListenerCount(): number {
  return listeners.size
}

// ---- Taps: "a button or another action (not a navigation icon) was pressed": the small orb takes one breath. ----
const tapListeners = new Set<() => void>()

export function subscribeTap(listener: () => void): () => void {
  tapListeners.add(listener)
  return () => {
    tapListeners.delete(listener)
  }
}

export function fireTap(): void {
  tapListeners.forEach((listener) => listener())
}

export function tapListenerCount(): number {
  return tapListeners.size
}
