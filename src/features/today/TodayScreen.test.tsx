import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { TodayScreen } from './TodayScreen'

describe('TodayScreen', () => {
  it('shows the date heading', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    expect(screen.getByText('יום שני, 16 בנובמבר')).toBeInTheDocument()
  })

  it('hero shows the next class with countdown, room and building', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    const hero = screen.getByRole('region', { name: 'השיעור הבא' })
    expect(hero).toHaveTextContent('בעוד 42 דקות')
    expect(hero).toHaveTextContent('09:00')
    expect(hero).toHaveTextContent('מבני נתונים (דוגמה)')
    expect(hero).toHaveTextContent('כיתה 204')
    expect(hero).toHaveTextContent('בניין B')
  })

  it('lists the classes left today in time order', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    const items = within(screen.getByRole('list', { name: 'שיעורי היום' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('09:00')
    expect(items[1]).toHaveTextContent('12:00')
  })

  it('keeps a class that is in progress in the list', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 10, 0) })
    const items = within(screen.getByRole('list', { name: 'שיעורי היום' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('12:00')
  })

  it('after the last class of the day: hero shows the next day with a class, list says none left', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 15, 0) })
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('יום רביעי')
    expect(screen.getByText('אין עוד שיעורים היום')).toBeInTheDocument()
  })

  it('on a Friday: says there are no classes today and shows next Monday, no crash', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 20, 10, 0) })
    expect(screen.getByText('אין שיעורים היום')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('יום שני')
  })

  it('says "מחר" when the next class is tomorrow', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 15, 20, 0) })
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('מחר')
  })

  it('names the date of a class that is a week or more away, not only the weekday', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 9, 1, 8, 0) })
    const hero = screen.getByRole('region', { name: 'השיעור הבא' })
    expect(hero).toHaveTextContent('יום שני, 26 באוקטובר')
    expect(hero).toHaveTextContent('09:00')
  })

  it('still says just the weekday for a class a few days away', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 15, 0) })
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('השיעור הבא, יום רביעי')
  })

  it('shows an empty hero when the semester has no classes left', () => {
    renderScreen(<TodayScreen />, { now: d(2027, 2, 1, 8, 0) })
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('אין שיעורים קרובים')
  })

  it('shows the nearest deadline with its course code and days left', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    const strip = screen.getByRole('link', { name: /תרגיל 1/ })
    expect(strip).toHaveTextContent('DS')
    expect(strip).toHaveTextContent('בעוד 7 ימים')
    expect(strip).toHaveAttribute('href', '/tasks')
  })

  it('builds the clock and the minutes up from zero when motion is full, and ends on the real values', () => {
    vi.useFakeTimers()
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18), preferences: { motion: 'full' } })
    const hero = screen.getByRole('region', { name: 'השיעור הבא' })
    expect(hero).toHaveTextContent('00:00')
    act(() => vi.advanceTimersByTime(2000))
    expect(hero).toHaveTextContent('09:00')
    expect(hero).toHaveTextContent('בעוד 42 דקות')
    vi.useRealTimers()
  })

  it('labels sample data', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    expect(screen.getByText('נתוני דוגמה')).toBeInTheDocument()
  })
})
