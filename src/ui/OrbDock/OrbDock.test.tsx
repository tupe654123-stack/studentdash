import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import { useActivity } from '../../hooks/useActivity'
import { renderScreen } from '../../testing/renderScreen'
import { ORB_TIMING } from '../orb/orbTiming'
import { OrbDock } from './OrbDock'

/** A button that starts an activity of the given length. */
function Starter({ ms }: { ms: number }) {
  const { begin } = useActivity()
  return (
    <button
      onClick={() => {
        const end = begin('בונה את היום', 0)
        setTimeout(end, ms)
      }}
    >
      start
    </button>
  )
}

function renderDock(ms: number) {
  return renderScreen(
    <>
      <Starter ms={ms} />
      <OrbDock />
    </>,
    { now: d(2026, 11, 16, 8, 0) },
  )
}

describe('OrbDock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows no status text for a short activity', () => {
    renderDock(300)
    fireEvent.click(screen.getByRole('button', { name: 'start' }))
    act(() => vi.advanceTimersByTime(350))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows the label only when the activity outlasts ORB_TIMING.statusAfterMs, and hides it afterwards', () => {
    const after = ORB_TIMING.statusAfterMs
    renderDock(after + 1000)
    fireEvent.click(screen.getByRole('button', { name: 'start' }))
    act(() => vi.advanceTimersByTime(after - 100))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByRole('status')).toHaveTextContent('בונה את היום')
    act(() => vi.advanceTimersByTime(1000 + 100))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('a normal screen change (ORB_TIMING.routeWorkMs) never shows the status text', () => {
    expect(ORB_TIMING.routeWorkMs).toBeLessThan(ORB_TIMING.statusAfterMs)
  })

  it('marks itself busy while an activity runs', () => {
    const { container } = renderDock(1000)
    const dock = container.querySelector('[data-working]')
    expect(dock).toHaveAttribute('data-working', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'start' }))
    expect(dock).toHaveAttribute('data-working', 'true')
  })

  it('is a single small orb with a polite live status region', () => {
    const { container } = renderDock(1000)
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(container.querySelector('canvas')).toHaveAttribute('data-variant', 'dock')
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  })
})
