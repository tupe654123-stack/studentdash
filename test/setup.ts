import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom has no canvas. Make getContext quietly return null so components that draw (the orb) can be rendered in tests.
// (Tests that run in the plain Node environment, like the worker's, have no canvas at all.)
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
}

// Remove rendered components between tests so they cannot affect each other.
afterEach(() => {
  cleanup()
})
