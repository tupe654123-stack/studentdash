import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import { WIDE_LAYOUT_QUERY } from '../../hooks/useLayout'
import { LINGER_MS } from '../../hooks/useLinger'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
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

  it('after the last class of the day: hero and list move on to the next day with a class', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 15, 0) })
    expect(screen.getByRole('region', { name: 'השיעור הבא' })).toHaveTextContent('יום רביעי')
    expect(within(screen.getByRole('list', { name: 'שיעורים, יום רביעי' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('שיעור אחד')).toBeInTheDocument()
  })

  it('on a Friday: shows the whole of next Monday, no crash', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 20, 10, 0) })
    expect(within(screen.getByRole('list', { name: 'שיעורים, יום שני' })).getAllByRole('listitem')).toHaveLength(2)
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
    expect(screen.getByText('אין שיעורים היום')).toBeInTheDocument()
  })

  it('shows the nearest deadline with its course and days left', () => {
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18) })
    const strip = screen.getByRole('link', { name: /תרגיל 1/ })
    expect(strip).toHaveTextContent('מבני נתונים')
    expect(strip).toHaveTextContent('בעוד 7 ימים')
    expect(strip).toHaveAttribute('href', '/tasks')
  })

  it('marks the nearest assignment as submitted in place, saves it, and then moves on to the next deadline', () => {
    vi.useFakeTimers()
    const storage = storageWith((data) => data)
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18), storage })
    fireEvent.click(screen.getByRole('button', { name: 'סמן כהוגש' }))
    expect(screen.getByRole('link', { name: /תרגיל 1/ })).toHaveTextContent('הוגש')
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').assignments[0].done).toBe(true)

    act(() => vi.advanceTimersByTime(LINGER_MS))
    expect(screen.queryByRole('link', { name: /תרגיל 1/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /מבחן מבני נתונים/ })).toHaveAttribute('href', '/exams')
    vi.useRealTimers()
  })

  it('a second press while the row is still there takes the mark back', () => {
    const storage = storageWith((data) => data)
    renderScreen(<TodayScreen />, { now: d(2026, 11, 16, 8, 18), storage })
    fireEvent.click(screen.getByRole('button', { name: 'סמן כהוגש' }))
    fireEvent.click(screen.getByRole('button', { name: 'סמן כלא הוגש' }))
    expect(screen.getByRole('button', { name: 'סמן כהוגש' })).toBeInTheDocument()
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').assignments[0].done).toBe(false)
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

describe('TodayScreen: tablet dashboard', () => {
  const setWide = (wide: boolean) =>
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        media: query,
        matches: query === WIDE_LAYOUT_QUERY ? wide : false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    })
  const now = d(2026, 11, 16, 8, 18)
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'))

  it('shows everything at a glance: cards for today, exams, tasks and courses', () => {
    setWide(true)
    renderScreen(<TodayScreen />, { now })
    for (const name of ['היום', 'מבחנים', 'מטלות', 'קורסים']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
  })

  it('keeps the next-class hero with its time, room and building', () => {
    setWide(true)
    renderScreen(<TodayScreen />, { now })
    const hero = screen.getByRole('region', { name: 'השיעור הבא' })
    expect(hero).toHaveTextContent('09:00')
    expect(hero).toHaveTextContent('מבני נתונים (דוגמה)')
    expect(hero).toHaveTextContent('כיתה 204')
  })

  it('lists the upcoming exam with its course, the open assignment with its code, and every course', () => {
    setWide(true)
    renderScreen(<TodayScreen />, { now })
    expect(within(screen.getByRole('region', { name: 'מבחנים' })).getByText(/מבני נתונים \(דוגמה\)/)).toBeInTheDocument()
    const tasks = within(screen.getByRole('region', { name: 'מטלות' }))
    expect(tasks.getByText('תרגיל 1 (דוגמה)')).toBeInTheDocument()
    const courses = within(screen.getByRole('region', { name: 'קורסים' }))
    expect(courses.getAllByRole('link')).toHaveLength(3 + 1) // the three courses and the "all" link
  })

  it('has a link from each card to its full screen', () => {
    setWide(true)
    renderScreen(<TodayScreen />, { now })
    expect(screen.getByRole('link', { name: 'כל המבחנים' })).toHaveAttribute('href', '/exams')
    expect(screen.getByRole('link', { name: 'כל המטלות' })).toHaveAttribute('href', '/tasks')
    expect(screen.getByRole('link', { name: 'כל הקורסים' })).toHaveAttribute('href', '/courses')
  })

  it('does not show finished assignments in the tasks card', () => {
    setWide(true)
    renderScreen(<TodayScreen />, {
      now,
      storage: storageWith((data) => ({ ...data, assignments: data.assignments.map((a) => ({ ...a, done: true })) })),
    })
    expect(within(screen.getByRole('region', { name: 'מטלות' })).queryByText('תרגיל 1 (דוגמה)')).not.toBeInTheDocument()
  })

  it('on a phone there is no dashboard: the cards for exams and courses are not on the home screen', () => {
    setWide(false)
    renderScreen(<TodayScreen />, { now })
    expect(screen.queryByRole('region', { name: 'קורסים' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'מטלות' })).not.toBeInTheDocument()
  })
})
