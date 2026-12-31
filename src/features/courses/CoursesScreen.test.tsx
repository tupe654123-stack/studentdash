import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { CourseDetailScreen } from './CourseDetailScreen'
import { CoursesScreen } from './CoursesScreen'
import { TimetableScreen } from './TimetableScreen'

const now = d(2026, 11, 16, 8, 18)

function renderCourses(path: string, storage?: Storage) {
  return renderScreen(
    <Routes>
      <Route path="/courses" element={<CoursesScreen />} />
      <Route path="/courses/:id" element={<CourseDetailScreen />} />
      <Route path="/timetable" element={<TimetableScreen />} />
    </Routes>,
    { now, path, storage },
  )
}

/** The course rows only: other links (the weekly timetable) sit on this screen too. */
const courseRows = () => screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/courses/'))

describe('CoursesScreen', () => {
  it('links from the weekly timetable to the one-time changes and holidays', () => {
    renderCourses('/timetable')
    expect(screen.getByRole('link', { name: 'שינויים וחופשות' })).toHaveAttribute('href', '/changes')
  })

  it('shows one row per course, in data order, each linking to its detail page', () => {
    renderCourses('/courses')
    const rows = courseRows()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('מבני נתונים (דוגמה)')
    expect(rows[0]).toHaveAttribute('href', '/courses/ds')
    expect(rows[1]).toHaveAttribute('href', '/courses/la')
    expect(rows[2]).toHaveAttribute('href', '/courses/os')
  })

  it("shows each course's next meeting", () => {
    renderCourses('/courses')
    const [ds, la, os] = courseRows()
    expect(ds).toHaveTextContent('שני 09:00, כיתה 204, בניין B')
    expect(la).toHaveTextContent('שני 12:00, כיתה 110, בניין A')
    expect(os).toHaveTextContent('רביעי 10:00, כיתה 301, בניין C')
  })

  it('shows the nearest assignment at the end of the row, and nothing for a course with none', () => {
    renderCourses('/courses')
    const [ds, la] = courseRows()
    expect(ds).toHaveTextContent('מטלה בעוד 7 ימים')
    expect(la).not.toHaveTextContent('מטלה')
    expect(la).not.toHaveTextContent('מבחן')
  })

  it('shows the exam when the exam is the nearest thing', () => {
    renderCourses('/courses', storageWith((data) => ({ ...data, assignments: [] })))
    expect(courseRows()[0]).toHaveTextContent('מבחן בעוד 84 ימים')
  })

  it('labels sample data', () => {
    renderCourses('/courses')
    expect(screen.getByText('נתוני דוגמה')).toBeInTheDocument()
  })

  it('does not label real data as sample data', () => {
    renderCourses('/courses', storageWith((data) => data))
    expect(screen.queryByText('נתוני דוגמה')).not.toBeInTheDocument()
  })

  it('says there are no courses when there are none', () => {
    renderCourses(
      '/courses',
      storageWith((data) => ({ ...data, courses: [], meetings: [], exams: [], assignments: [] })),
    )
    expect(screen.getByText('אין קורסים עדיין')).toBeInTheDocument()
  })

  it('opens the course detail page when a row is clicked', async () => {
    renderCourses('/courses')
    await userEvent.click(courseRows()[0])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים (דוגמה)')
  })
})

describe('CourseDetailScreen', () => {
  it('lists the meetings, exams and assignments of the course', () => {
    renderCourses('/courses/ds')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים (דוגמה)')
    const meetings = screen.getByRole('list', { name: 'מפגשים' })
    expect(meetings).toHaveTextContent('יום שני')
    expect(meetings).toHaveTextContent('09:00–11:00')
    expect(meetings).toHaveTextContent('כיתה 204')
    expect(meetings).toHaveTextContent('בניין B')
    expect(within(screen.getByRole('list', { name: 'מבחנים' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('list', { name: 'מטלות' })).toHaveTextContent('תרגיל 1 (דוגמה)')
  })

  it('shows "קורס לא נמצא" with a way back for an unknown course', () => {
    renderCourses('/courses/nope')
    expect(screen.getByText('קורס לא נמצא')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /חזרה לקורסים/ })).toHaveAttribute('href', '/courses')
  })
})
