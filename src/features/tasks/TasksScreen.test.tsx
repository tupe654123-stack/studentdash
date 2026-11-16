import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { Assignment } from '../../domain/types'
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
  it('lists the sample assignment with its course code, title and due phrase', () => {
    renderTasks()
    expect(items()).toHaveLength(1)
    expect(items()[0]).toHaveTextContent('DS')
    expect(items()[0]).toHaveTextContent('תרגיל 1 (דוגמה)')
    expect(items()[0]).toHaveTextContent('בעוד 7 ימים, 23:59')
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

  it('shows "באיחור" for an open assignment past its due time', () => {
    renderTasks(undefined, d(2026, 11, 24, 10, 0))
    expect(items()[0]).toHaveTextContent('באיחור')
  })

  it('lists overdue first, then open by due date, then done ones last', () => {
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
    expect(rows[3]).toHaveTextContent('מטלה C')
  })

  it('shows links to the assignment and its file when they exist, opening in a new tab', () => {
    renderTasks([task('A', '2026-11-30T23:59:00', { url: 'https://moodle.example/a', pdfUrl: 'https://moodle.example/a.pdf' })])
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
