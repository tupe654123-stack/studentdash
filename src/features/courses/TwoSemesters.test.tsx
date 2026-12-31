import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../../app/routes'
import { STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { AppData } from '../../domain/types'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { twoSemesters } from '../../testing/twoSemesters'

const IN_A = d(2026, 12, 31, 8, 0)
const IN_B = d(2027, 3, 10, 8, 0)
const open = (path: string, now: Date, storage = storageWith(twoSemesters)) => renderScreen(<AppRoutes />, { now, storage, path })
const toB = () => fireEvent.click(screen.getByRole('button', { name: 'סמסטר ב׳' }))

describe('two semesters', () => {
  it('courses: only the current semester, the other one after a press, and back from a course to its semester', () => {
    open('/courses', IN_A)
    expect(screen.getByText('מבני נתונים (דוגמה)')).toBeInTheDocument()
    expect(screen.queryByText('רשתות (דוגמה)')).not.toBeInTheDocument()
    toB()
    expect(screen.queryByText('מבני נתונים (דוגמה)')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('רשתות (דוגמה)'))
    fireEvent.click(screen.getByRole('link', { name: /קורסים/ }))
    expect(screen.getByRole('button', { name: 'סמסטר ב׳' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a next class that is weeks away is shown with its date', () => {
    open('/courses?term=2027-b', IN_A)
    expect(screen.getByText(/7 במרץ/)).toBeInTheDocument()
  })

  it('no choice of semester while there is only one', () => {
    open('/courses', IN_A, storageWith((data) => data))
    expect(screen.queryByRole('group', { name: 'סמסטר' })).not.toBeInTheDocument()
  })

  it('exams: semester B is apart, and a second sitting of semester A stays in sight and is named after B began', () => {
    const { unmount } = open('/exams', IN_A)
    expect(screen.queryByText('רשתות (דוגמה)')).not.toBeInTheDocument()
    unmount()
    open('/exams', IN_B)
    expect(screen.getByRole('button', { name: /המבחן הבא/ })).toHaveTextContent(/מבני נתונים.*סמסטר א׳/)
    expect(screen.getByText('רשתות (דוגמה)')).toBeInTheDocument()
  })

  it('timetable: the week of semester B comes from the college calendar', () => {
    open('/timetable', IN_A)
    expect(screen.queryByText('רשתות (דוגמה)')).not.toBeInTheDocument()
    toB()
    expect(within(screen.getByRole('list', { name: 'יום ראשון' })).getByText('רשתות (דוגמה)')).toBeInTheDocument()
    expect(screen.queryByText('מבני נתונים (דוגמה)')).not.toBeInTheDocument()
    expect(screen.getByText('תאריכי סמסטר א׳')).toBeInTheDocument()
  })

  it('tasks: every open assignment is on the screen, those of semester B under its name until it begins', () => {
    const { unmount } = open('/tasks', IN_A)
    expect(within(screen.getByRole('list', { name: 'מטלות' })).getByText('פרויקט מסכם')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'סמסטר ב׳' })).getByText('תרגיל רשתות')).toBeInTheDocument()
    unmount()
    open('/tasks', IN_B)
    const list = within(screen.getByRole('list', { name: 'מטלות' }))
    expect(list.getByText('פרויקט מסכם')).toBeInTheDocument()
    expect(list.getByText('תרגיל רשתות')).toBeInTheDocument()
  })

  it('a course added while semester B is on screen belongs to semester B', () => {
    const storage = storageWith(twoSemesters)
    open('/courses?term=2027-b', IN_A, storage)
    fireEvent.click(screen.getByRole('button', { name: 'הוספת קורס' }))
    fireEvent.change(screen.getByLabelText('שם הקורס'), { target: { value: 'סדנה' } })
    fireEvent.click(screen.getByRole('button', { name: 'שמור' }))
    expect(screen.getByText('סדנה')).toBeInTheDocument()
    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!) as AppData
    expect(saved.courses.find((course) => course.name === 'סדנה')?.terms).toEqual(['2027-b'])
  })
})
