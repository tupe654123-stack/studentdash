import { act, render, renderHook, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ORB_TIMING } from '../ui/orb/orbTiming'
import { ActivityProvider, useActivity, useRouteActivity } from './useActivity'

describe('useActivity', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is working with the given label between begin and end', () => {
    const { result } = renderHook(() => useActivity(), { wrapper: ActivityProvider })
    expect(result.current.working).toBe(false)

    let end = () => {}
    act(() => {
      end = result.current.begin('בונה את היום', 0)
    })
    expect(result.current.working).toBe(true)
    expect(result.current.label).toBe('בונה את היום')

    act(() => end())
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.working).toBe(false)
  })

  it('stays working for the minimum time even if the work ends at once', () => {
    const { result } = renderHook(() => useActivity(), { wrapper: ActivityProvider })
    act(() => {
      result.current.begin('x')() // begin and end immediately, default minimum
    })
    expect(result.current.working).toBe(true)
    act(() => vi.advanceTimersByTime(ORB_TIMING.routeWorkMs - 1))
    expect(result.current.working).toBe(true)
    act(() => vi.advanceTimersByTime(2))
    expect(result.current.working).toBe(false)
  })

  it('stays working until every overlapping activity has ended', () => {
    const { result } = renderHook(() => useActivity(), { wrapper: ActivityProvider })
    let endA = () => {}
    let endB = () => {}
    act(() => {
      endA = result.current.begin('a', 0)
      endB = result.current.begin('b', 0)
    })
    expect(result.current.label).toBe('b')
    act(() => endA())
    act(() => vi.advanceTimersByTime(5))
    expect(result.current.working).toBe(true)
    act(() => endB())
    act(() => vi.advanceTimersByTime(5))
    expect(result.current.working).toBe(false)
  })

  it('is safe outside the provider: never working, begin does nothing', () => {
    const { result } = renderHook(() => useActivity())
    expect(result.current.working).toBe(false)
    expect(() => result.current.begin('x')()).not.toThrow()
  })
})

describe('useRouteActivity', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function Probe() {
    useRouteActivity()
    const { working, label } = useActivity()
    const navigate = useNavigate()
    return (
      <>
        <output>{working ? `working:${label}` : 'idle'}</output>
        <button onClick={() => navigate('/exams')}>to exams</button>
      </>
    )
  }

  it('starts a short activity with a Hebrew label on every screen change', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ActivityProvider>
          <Probe />
        </ActivityProvider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('working:בונה את היום')
    act(() => vi.advanceTimersByTime(ORB_TIMING.routeWorkMs + 5))
    expect(screen.getByRole('status')).toHaveTextContent('idle')

    act(() => screen.getByRole('button', { name: 'to exams' }).click())
    expect(screen.getByRole('status')).toHaveTextContent('working:בונה את לוח המבחנים')
  })

  it('does not get stuck busy under React StrictMode (effects run twice in development)', () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <ActivityProvider>
            <Probe />
          </ActivityProvider>
        </MemoryRouter>
      </StrictMode>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('working:')
    act(() => vi.advanceTimersByTime(ORB_TIMING.routeWorkMs + 5))
    expect(screen.getByRole('status')).toHaveTextContent('idle')
  })
})
