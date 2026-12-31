import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { Assignment } from '../../domain/types'
import { FOLD_MS, LINGER_MS, SETTLE_MS } from '../../hooks/useLinger'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { TasksScreen } from './TasksScreen'

const now = d(2026, 11, 16, 8, 18)

const task = (id: string, due: string, extra: Partial<Assignment> = {}): Assignment => ({
  id,
  courseId: 'ds',
  title: `מטלה ${id}`,
  due,
  done: false,
  source: 'manual',
  ...extra,
})

function renderTasks(assignments?: Assignment[], at: Date = now) {
  return renderScreen(<TasksScreen />, {
    now: at,
    storage: assignments ? storageWith((data) => ({ ...data, assignments })) : undefined,
  })
}

const items = () => within(screen.getByRole('list', { name: 'מטלות' })).getAllByRole('listitem')

describe('TasksScreen', () => {
  it('lists the sample assignment with its course, title and due day', () => {
    renderTasks()
    expect(items()).toHaveLength(1)
    expect(items()[0]).toHaveTextContent('מבני נתונים')
    expect(items()[0]).toHaveTextContent('תרגיל 1 (דוגמה)')
    expect(items()[0]).toHaveTextContent('בעוד 7 ימים')
    expect(screen.getByText('מטלה אחת פתוחה')).toBeInTheDocument()
  })

  it('marks an assignment done when its checkbox is pressed, and saves it', async () => {
    const storage = memoryStorage()
    renderScreen(<TasksScreen />, { now, storage })

    await userEvent.click(screen.getByRole('button', { name: 'סמן כהוגש' }))

    expect(screen.getByRole('button', { name: 'סמן כלא הוגש' })).toBeInTheDocument()
    expect(items()[0]).toHaveTextContent('הוגש')
    expect(screen.getByText('הכול הוגש')).toBeInTheDocument()
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').assignments[0].done).toBe(true)
  })

  it('can un-mark an assignment again', async () => {
    renderTasks()
    await userEvent.click(screen.getByRole('button', { name: 'סמן כהוגש' }))
    await userEvent.click(screen.getByRole('button', { name: 'סמן כלא הוגש' }))
    expect(screen.getByRole('button', { name: 'סמן כהוגש' })).toBeInTheDocument()
  })

  it('keeps a just-submitted assignment in place for a moment, then folds it away', () => {
    vi.useFakeTimers()
    renderTasks([task('A', '2026-11-30T23:59:00'), task('B', '2026-12-02T23:59:00')])
    fireEvent.click(screen.getAllByRole('button', { name: 'סמן כהוגש' })[0])
    expect(items()).toHaveLength(2)
    expect(items()[0]).toHaveTextContent('הוגש')

    act(() => vi.advanceTimersByTime(LINGER_MS))
    expect(items()).toHaveLength(1)
    expect(items()[0]).toHaveTextContent('מטלה B')
    expect(screen.getByRole('button', { name: /^מטלה אחת הוגשה/ })).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('shows "באיחור" for an open assignment past its due time', () => {
    renderTasks(undefined, d(2026, 11, 24, 10, 0))
    expect(items()[0]).toHaveTextContent('באיחור')
  })

  it('lists overdue first, then open by due date; submitted ones are folded below', async () => {
    renderTasks([
      task('A', '2026-11-30T23:59:00'),
      task('C', '2026-11-10T23:59:00', { done: true }),
      task('B', '2026-11-20T23:59:00'),
      task('D', '2026-11-12T23:59:00'),
    ])
    const rows = items()
    expect(rows[0]).toHaveTextContent('מטלה D')
    expect(rows[1]).toHaveTextContent('מטלה B')
    expect(rows[2]).toHaveTextContent('מטלה A')
    expect(rows).toHaveLength(3)
    expect(screen.queryByText('מטלה C')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^מטלה אחת הוגשה/ }))
    expect(within(screen.getByRole('list', { name: 'מטלות שהוגשו' })).getByText('מטלה C')).toBeInTheDocument()
  })

  it('shows links to the assignment and its file when they exist, opening in a new tab', async () => {
    renderTasks([task('A', '2026-11-30T23:59:00', { url: 'https://moodle.example/a', pdfUrl: 'https://moodle.example/a.pdf' })])
    await userEvent.click(screen.getByRole('button', { name: /^מטלה A/ }))
    const page = screen.getByRole('link', { name: /פתח את המטלה/ })
    expect(page).toHaveAttribute('href', 'https://moodle.example/a')
    expect(page).toHaveAttribute('target', '_blank')
    expect(page).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('link', { name: /קובץ המטלה/ })).toHaveAttribute('href', 'https://moodle.example/a.pdf')
  })

  it('shows no links when the assignment has none', () => {
    renderTasks()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no assignments', () => {
    renderTasks([])
    expect(screen.getAllByText('אין מטלות').length).toBeGreaterThan(0)
    expect(screen.queryByRole('list', { name: 'מטלות' })).not.toBeInTheDocument()
  })

  it('labels sample data', () => {
    renderTasks()
    expect(screen.getByText('נתוני דוגמה')).toBeInTheDocument()
  })
})

describe('marks that can be trusted', () => {
  const three = () => renderTasks([task('A', '2026-11-30T23:59:00'), task('B', '2026-12-02T23:59:00'), task('C', '2026-12-04T23:59:00')])
  const mark = (index: number) => fireEvent.click(items()[index]!.querySelector('button')!)

  it('moves no row while the student is still marking, and ignores a press right after the rows moved', () => {
    vi.useFakeTimers()
    three()
    mark(0)
    act(() => vi.advanceTimersByTime(LINGER_MS - FOLD_MS - 100))
    mark(1)
    act(() => vi.advanceTimersByTime(LINGER_MS - FOLD_MS - 100))
    expect(items()).toHaveLength(3)
    act(() => vi.advanceTimersByTime(100 + FOLD_MS))
    expect(items()).toHaveLength(1)
    mark(0)
    expect(items()[0]).not.toHaveTextContent('הוגש')
    act(() => vi.advanceTimersByTime(SETTLE_MS))
    mark(0)
    expect(items()[0]).toHaveTextContent('הוגש')
    vi.useRealTimers()
  })

  it('names what was marked and takes it back, also after the row is gone', () => {
    vi.useFakeTimers()
    three()
    mark(1)
    act(() => vi.advanceTimersByTime(LINGER_MS + SETTLE_MS))
    expect(items()).toHaveLength(2)
    expect(screen.getByRole('status')).toHaveTextContent('סומנה כהוגשה: מטלה B')
    fireEvent.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(items()).toHaveLength(3)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('shows the deadline of a submitted assignment, and names the ones that are not due yet', () => {
    renderTasks([task('a', '2026-11-10T09:00:00', { done: true }), task('b', '2026-11-20T09:00:00', { done: true })])
    fireEvent.click(screen.getByRole('button', { name: /^2 מטלות הוגשו\s*מטלה b ועוד 1$/ }))
    expect(screen.getByRole('list', { name: 'מטלות שהוגשו' })).toHaveTextContent('להגשה עד 20.11')
  })

  it('leaves an assignment open when the college calendar shows a submission, and says it', () => {
    renderTasks([task('a', '2026-11-20T09:00:00', { college: 'submitted' })])
    expect(items()[0]).toHaveTextContent('לפי יומן המכללה כבר הוגשה')
  })
})

describe('personal events', () => {
  const event = (date: string, title: string) => ({ id: `${title}-${date}`, title, date, start: '08:00', end: '18:00' })
  const show = (personalEvents: ReturnType<typeof event>[]) =>
    renderScreen(<TasksScreen />, { now, storage: storageWith((data) => ({ ...data, personalEvents })) })
  const list = () => within(screen.getByRole('list', { name: 'אירועים אישיים' }))

  it('shows an event that repeats day after day as one line, and opens each of its days', async () => {
    show([event('2026-11-22', 'שבוע פתיחה'), event('2026-11-23', 'שבוע פתיחה'), event('2026-11-24', 'שבוע פתיחה')])
    expect(list().getAllByRole('listitem')).toHaveLength(1)
    expect(list().getByRole('listitem')).toHaveTextContent('22 עד 24 בנובמבר')
    await userEvent.click(list().getByRole('button'))
    await userEvent.click(screen.getByRole('button', { name: 'יום שני, 23 בנובמבר' }))
    expect(screen.getByLabelText('תאריך')).toHaveValue('2026-11-23')
  })

  it('shows the nearest three; later and past ones are counted and open on a press', async () => {
    show([event('2026-11-10', 'עבר'), ...['20', '22', '24', '26'].map((day) => event(`2026-11-${day}`, `אירוע ${day}`))])
    expect(list().getAllByRole('listitem')).toHaveLength(3)
    expect(list().queryByText('עבר')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'עוד 2 אירועים' }))
    expect(list().getAllByRole('listitem')).toHaveLength(5)
    expect(list().getAllByRole('listitem')[4]).toHaveTextContent('לפני 6 ימים')
  })
})
