import { act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { DaysLeft } from './DaysLeft'

const now = d(2026, 11, 16, 8, 0)

afterEach(() => vi.useRealTimers())

describe('DaysLeft', () => {
  it.each([
    [0, 'היום'],
    [1, 'מחר'],
    [35, 'בעוד 35 ימים'],
    [-12, 'לפני 12 ימים'],
  ])('%i days with motion off: the final words at once', (days, text) => {
    renderScreen(<DaysLeft days={days} />, { now, preferences: { motion: 'off' } })
    expect(document.body).toHaveTextContent(text)
  })

  it('counts up from 0, and keeps the room of the final number all along', () => {
    vi.useFakeTimers()
    renderScreen(<DaysLeft days={35} />, { now, preferences: { motion: 'full' } })
    const number = document.querySelector('span[style*="min-width"]')!
    expect(number).toHaveTextContent(/^0$/)
    expect(number.getAttribute('style')).toContain('min-width: 2ch')
    act(() => vi.advanceTimersByTime(2500))
    expect(document.body).toHaveTextContent('בעוד 35 ימים')
  })
})
