import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NowProvider, useNow } from './useNow'

function Clock() {
  const now = useNow()
  return <output>{`${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`}</output>
}

describe('NowProvider and useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 16, 9, 0))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('updates after 60 seconds', () => {
    render(
      <NowProvider>
        <Clock />
      </NowProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('9:00')
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByRole('status')).toHaveTextContent('9:01')
  })

  it('stays fixed when a value is given (for tests)', () => {
    render(
      <NowProvider value={new Date(2026, 10, 16, 8, 18)}>
        <Clock />
      </NowProvider>,
    )
    act(() => {
      vi.advanceTimersByTime(5 * 60_000)
    })
    expect(screen.getByRole('status')).toHaveTextContent('8:18')
  })

  it('refreshes when the app becomes visible again (iPhone resume)', () => {
    render(
      <NowProvider>
        <Clock />
      </NowProvider>,
    )
    vi.setSystemTime(new Date(2026, 10, 16, 9, 45))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByRole('status')).toHaveTextContent('9:45')
  })

  it('throws a clear error when used outside the provider', () => {
    expect(() => render(<Clock />)).toThrow(/NowProvider/)
  })
})
