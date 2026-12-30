import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import type { Motion } from '../../domain/types'
import { renderScreen } from '../../testing/renderScreen'
import { DoneButton } from './DoneButton'
import { SPARK } from './spark'

/** Renders the ring and counts the animations it starts: one for the ring itself and one for each dot. */
async function press(done: boolean, motion: Motion): Promise<number> {
  const animate = vi.fn(() => ({}) as Animation)
  Element.prototype.animate = animate
  renderScreen(<DoneButton done={done} onToggle={() => {}} />, { now: d(2026, 11, 16, 8, 0), preferences: { motion } })
  await userEvent.click(screen.getByRole('button'))
  return animate.mock.calls.length
}

describe('DoneButton', () => {
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate')
    document.querySelectorAll('body > span').forEach((dot) => dot.remove())
  })

  it('plays the spark when an assignment is marked as submitted', async () => {
    expect(await press(false, 'full')).toBe(1 + SPARK.dots)
  })

  it('is quiet when the mark is removed', async () => {
    expect(await press(true, 'full')).toBe(0)
  })

  it('respects the motion setting: calm keeps only the breath of the ring, off plays nothing', async () => {
    expect(await press(false, 'calm')).toBe(1)
  })

  it('plays nothing when motion is off', async () => {
    expect(await press(false, 'off')).toBe(0)
  })
})
