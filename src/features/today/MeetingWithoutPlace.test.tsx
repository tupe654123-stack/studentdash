import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CourseDetailScreen } from '../courses/CourseDetailScreen'
import { CoursesScreen } from '../courses/CoursesScreen'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { TodayScreen } from './TodayScreen'

// Monday 16 November 2026, 08:18: the next class (data structures at 09:00) is today.
const now = d(2026, 11, 16, 8, 18)

/** The sample timetable with every class stripped of its room and building (a class at a college that has no such codes). */
const noPlace = () => storageWith((data) => ({ ...data, meetings: data.meetings.map(({ room: _room, building: _building, ...rest }) => rest) }))

function expectNoPlaceText(): void {
  expect(screen.queryByText(/כיתה/)).not.toBeInTheDocument()
  expect(screen.queryByText(/בניין/)).not.toBeInTheDocument()
  expect(document.body.textContent).not.toContain('undefined')
}

describe('a class without room and building', () => {
  it('Today shows the next class without any room or building', () => {
    renderScreen(<TodayScreen />, { now, storage: noPlace() })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים')
    expectNoPlaceText()
  })

  it('the courses list shows the next meeting as just a day and time', () => {
    renderScreen(<CoursesScreen />, { now, storage: noPlace() })
    expect(screen.getAllByText(/09:00/).length).toBeGreaterThan(0)
    expectNoPlaceText()
  })

  it('a course page lists its classes by day and time only', () => {
    // The exam of the sample data has a room too, so strip that as well: this test is about the classes.
    const storage = storageWith((data) => ({
      ...data,
      meetings: data.meetings.map(({ room: _room, building: _building, ...rest }) => rest),
      exams: data.exams.map(({ room: _room, building: _building, ...rest }) => rest),
    }))
    renderScreen(
      <Routes>
        <Route path="/courses/:id" element={<CourseDetailScreen />} />
      </Routes>,
      { now, storage, path: '/courses/ds' },
    )
    expect(screen.getAllByText(/09:00/).length).toBeGreaterThan(0)
    expectNoPlaceText()
  })

  it('a class with only a room shows the room and no building', () => {
    const roomOnly = storageWith((data) => ({ ...data, meetings: data.meetings.map(({ building: _building, ...rest }) => rest) }))
    renderScreen(<TodayScreen />, { now, storage: roomOnly })
    expect(screen.getAllByText(/כיתה/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/בניין/)).not.toBeInTheDocument()
  })
})
