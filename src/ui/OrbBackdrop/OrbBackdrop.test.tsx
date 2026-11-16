import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import { useActivity } from '../../hooks/useActivity'
import { renderScreen } from '../../testing/renderScreen'
import { OrbBackdrop } from './OrbBackdrop'

const now = d(2026, 11, 16, 8, 0)

describe('OrbBackdrop', () => {
  it('draws one big decorative orb that never reacts to activity', () => {
    const { container } = renderScreen(<OrbBackdrop />, { now })
    const wrapper = container.querySelector('[data-reactive]')
    expect(wrapper).toHaveAttribute('data-reactive', 'false')
    expect(wrapper).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(container.querySelector('canvas')).toHaveAttribute('data-variant', 'backdrop')
  })

  it('stays in place on Today and moves away on every other screen', () => {
    const today = renderScreen(<OrbBackdrop />, { now, path: '/' })
    expect(today.container.querySelector('[data-reactive]')).toHaveAttribute('data-away', 'false')
    today.unmount()

    for (const path of ['/courses', '/tasks', '/exams', '/settings']) {
      const other = renderScreen(<OrbBackdrop />, { now, path })
      expect(other.container.querySelector('[data-reactive]')).toHaveAttribute('data-away', 'true')
      other.unmount()
    }
  })

  it('does not change while the app is working', () => {
    vi.useFakeTimers()
    function Starter() {
      const { begin } = useActivity()
      return <button onClick={() => begin('x', 1000)()}>start</button>
    }
    const { container } = renderScreen(
      <>
        <Starter />
        <OrbBackdrop />
      </>,
      { now },
    )
    const before = container.querySelector('[data-reactive]')?.outerHTML
    fireEvent.click(screen.getByRole('button', { name: 'start' }))
    act(() => vi.advanceTimersByTime(100))
    expect(container.querySelector('[data-reactive]')?.outerHTML).toBe(before)
    vi.useRealTimers()
  })
})
