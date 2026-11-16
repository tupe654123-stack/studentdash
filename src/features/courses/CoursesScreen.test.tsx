import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from '../../data/sampleData'
import { STORAGE_KEY } from '../../data/storage'
import type { AppData } from '../../domain/types'
import { d } from '../../domain/fixtures'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { CourseDetailScreen } from './CourseDetailScreen'
import { CoursesScreen } from './CoursesScreen'

const now = d(2026, 11, 16, 8, 18)

function storageWith(change: (data: AppData) => AppData): Storage {
  return memoryStorage({ [STORAGE_KEY]: JSON.stringify(change({ ...structuredClone(SAMPLE_DATA), isSample: false })) })
}

function renderCourses(path: string, storage?: Storage) {
  return renderScreen(
    <Routes>
      <Route path="/courses" element={<CoursesScreen />} />
      <Route path="/courses/:id" element={<CourseDetailScreen />} />
    </Routes>,
    { now, path, storage },
  )
}

describe('CoursesScreen', () => {
  it('shows one card per course, in data order, each linking to its detail page', () => {
    renderCourses('/courses')
    const cards = screen.getAllByRole('link')
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent('DS')
    expect(cards[0]).toHaveTextContent('מבני נתונים (דוגמה)')
    expect(cards[0]).toHaveAttribute('href', '/courses/ds')
    expect(cards[1]).toHaveTextContent('LA')
    expect(cards[2]).toHaveTextContent('OS')
  })

  it("shows each course's next meeting", () => {
    renderCourses('/courses')
    const [ds, la, os] = screen.getAllByRole('link')
    expect(ds).toHaveTextContent('שני 09:00, כיתה 204, בניין B')
    expect(la).toHaveTextContent('שני 12:00, כיתה 110, בניין A')
    expect(os).toHaveTextContent('רביעי 10:00, כיתה 301, בניין C')
  })

  it('shows the nearest assignment as a chip, and nothing for a course with none', () => {
    renderCourses('/courses')
    const [ds, la] = screen.getAllByRole('link')
    expect(ds).toHaveTextContent('מטלה בעוד 7 ימים')
    expect(la).not.toHaveTextContent('מטלה')
    expect(la).not.toHaveTextContent('מבחן')
  })

  it('shows the exam chip when the exam is the nearest thing', () => {
    renderCourses('/courses', storageWith((data) => ({ ...data, assignments: [] })))
    expect(screen.getAllByRole('link')[0]).toHaveTextContent('מבחן בעוד 84 ימים')
  })

  it('says there are no courses when there are none', () => {
    renderCourses(
      '/courses',
      storageWith((data) => ({ ...data, courses: [], meetings: [], exams: [], assignments: [] })),
    )
    expect(screen.getByText('אין קורסים עדיין')).toBeInTheDocument()
  })

  it('opens the course detail page when a card is clicked', async () => {
    renderCourses('/courses')
    await userEvent.click(screen.getAllByRole('link')[0])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים (דוגמה)')
  })
})

describe('CourseDetailScreen', () => {
  it('lists the meetings, exams and assignments of the course', () => {
    renderCourses('/courses/ds')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים (דוגמה)')
    const meetings = screen.getByRole('list', { name: 'מפגשים' })
    expect(meetings).toHaveTextContent('יום שני 09:00–11:00')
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
