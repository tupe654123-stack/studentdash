import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Exam } from '../../domain/types'
import { d } from '../../domain/fixtures'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { ExamsScreen } from './ExamsScreen'

const now = d(2026, 11, 16, 20, 0)

const exam = (id: string, date: string, extra: Partial<Exam> = {}): Exam => ({ id, courseId: 'ds', date, ...extra })

function renderExams(exams?: Exam[]) {
  return renderScreen(<ExamsScreen />, {
    now,
    storage: exams ? storageWith((data) => ({ ...data, exams })) : undefined,
  })
}

const items = () => within(screen.getByRole('list', { name: 'מבחנים' })).getAllByRole('listitem')

describe('ExamsScreen', () => {
  it('shows the sample exam with days left, course, date, time, room and moed', () => {
    renderExams()
    expect(items()).toHaveLength(1)
    const [item] = items()
    expect(item).toHaveTextContent('84')
    expect(item).toHaveTextContent('ימים')
    expect(item).toHaveTextContent('מבני נתונים (דוגמה)')
    expect(item).toHaveTextContent('יום שני, 8 בפברואר')
    expect(item).toHaveTextContent('09:00')
    expect(item).toHaveTextContent('TBD')
    expect(item).toHaveTextContent('מועד א׳')
  })

  it('says "היום" for an exam today', () => {
    renderExams([exam('today', '2026-11-16')])
    expect(items()[0]).toHaveTextContent('היום')
  })

  it('renders an exam with no time, room or building without printing "undefined"', () => {
    renderExams([exam('bare', '2027-02-01')])
    expect(items()[0]).not.toHaveTextContent('undefined')
    expect(items()[0]).not.toHaveTextContent('כיתה')
  })

  it('hides past exams', () => {
    renderExams([exam('past', '2026-11-15'), exam('future', '2027-03-01')])
    expect(items()).toHaveLength(1)
    expect(items()[0]).toHaveTextContent('105')
  })

  it('sorts the soonest exam first', () => {
    renderExams([exam('late', '2027-03-01'), exam('soon', '2027-02-01')])
    expect(items()[0]).toHaveTextContent('77')
    expect(items()[1]).toHaveTextContent('105')
  })

  it('shows the building when the exam has one', () => {
    renderExams([exam('b', '2027-02-01', { room: '204', building: 'B' })])
    expect(items()[0]).toHaveTextContent('כיתה 204')
    expect(items()[0]).toHaveTextContent('בניין B')
  })

  it('says how many exams are ahead in the header', () => {
    renderExams([exam('a', '2027-02-01'), exam('b', '2027-02-02')])
    expect(screen.getByText('2 מבחנים קרובים')).toBeInTheDocument()
  })

  it('shows an empty state when there are no upcoming exams', () => {
    renderExams([])
    expect(screen.getAllByText('אין מבחנים קרובים').length).toBeGreaterThan(0)
    expect(screen.queryByRole('list', { name: 'מבחנים' })).not.toBeInTheDocument()
  })

  it('counts the days up from 0 when motion is full, and ends on the real number', () => {
    vi.useFakeTimers()
    renderScreen(<ExamsScreen />, { now, preferences: { motion: 'full' } })
    expect(items()[0]).toHaveTextContent('0')
    expect(items()[0]).not.toHaveTextContent('84')
    act(() => vi.advanceTimersByTime(2500))
    expect(items()[0]).toHaveTextContent('84')
    vi.useRealTimers()
  })

  it('labels sample data', () => {
    renderExams()
    expect(screen.getByText('נתוני דוגמה')).toBeInTheDocument()
  })
})
