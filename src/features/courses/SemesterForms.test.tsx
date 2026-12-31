// Adding, editing and deleting courses, weekly classes and exams, through the real screens and the real storage.
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadAppData, STORAGE_KEY } from '../../data/storage'
import { d } from '../../domain/fixtures'
import type { AppData } from '../../domain/types'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { ExamsScreen } from '../exams/ExamsScreen'
import { CourseDetailScreen } from './CourseDetailScreen'
import { CoursesScreen } from './CoursesScreen'
import { TimetableScreen } from './TimetableScreen'

const now = d(2026, 11, 16, 8, 18)

function open(path: string, change: (data: AppData) => AppData = (data) => data) {
  const storage = storageWith(change)
  renderScreen(
    <Routes>
      <Route path="/courses" element={<CoursesScreen />} />
      <Route path="/courses/:id" element={<CourseDetailScreen />} />
      <Route path="/timetable" element={<TimetableScreen />} />
      <Route path="/exams" element={<ExamsScreen />} />
    </Routes>,
    { now, path, storage },
  )
  return {
    /** What a fresh start of the app would load: proves that what was saved is also accepted back. */
    saved: () => loadAppData(storage)!,
    raw: () => storage.getItem(STORAGE_KEY),
  }
}

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const form = (name: string) => within(screen.getByRole('dialog', { name }))
const save = () => press('שמור')
const set = (label: string, value: string) => fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(label), { target: { value } })

afterEach(() => vi.restoreAllMocks())

describe('courses', () => {
  it('adds a course from its name alone: a code and an unused colour are filled in', async () => {
    const { saved } = open('/courses')
    await press('הוספת קורס')
    set('שם הקורס', '  Discrete Math ')
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Discrete Math')).toBeInTheDocument()
    expect(saved().courses.at(-1)).toEqual({ id: 'dm', code: 'DM', name: 'Discrete Math', color: '#F5C842' })
  })

  it('saves the code and colour the user chose', async () => {
    const { saved } = open('/courses')
    await press('הוספת קורס')
    set('שם הקורס', 'חדווא')
    set('קוד קצר (לא חובה)', 'CALC')
    await userEvent.click(form('קורס חדש').getByRole('radio', { name: 'ירוק' }))
    await save()
    expect(saved().courses.at(-1)).toMatchObject({ code: 'CALC', color: '#7ED957' })
  })

  it('refuses a course without a name and changes nothing', async () => {
    const { raw } = open('/courses')
    const before = raw()
    await press('הוספת קורס')
    await save()
    expect(form('קורס חדש').getByRole('alert')).toHaveTextContent('נא להזין שם לקורס')
    expect(raw()).toBe(before)
  })

  it('edits a course, keeping its id and a colour that is not in the list', async () => {
    const { saved } = open('/courses/ds')
    await press('פעולות')
    await press('עריכת הקורס')
    expect(form('עריכת קורס').getByRole('radio', { name: 'הצבע הנוכחי' })).toBeChecked()
    set('שם הקורס', 'מבני נתונים ב')
    await save()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מבני נתונים ב')
    expect(saved().courses[0]).toEqual({ id: 'ds', code: 'DS', name: 'מבני נתונים ב', color: '#6EA8FF' })
  })

  it('deletes a course with everything in it, only after confirming, and returns to the list', async () => {
    const { saved } = open('/courses/ds')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await press('פעולות')
    await press('עריכת הקורס')
    await press('מחק')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await press('מחק')
    expect(confirm.mock.calls[0]![0]).toContain('מבחן אחד ומטלה אחת')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('קורסים')
    expect(saved()).toMatchObject({ exams: [], assignments: [] })
    expect(saved().courses.map((course) => course.id)).toEqual(['la', 'os'])
    expect(saved().meetings.some((meeting) => meeting.courseId === 'ds')).toBe(false)
  })
})

describe('weekly classes', () => {
  it('opens from the courses screen and shows the week by day', async () => {
    open('/courses')
    await userEvent.click(screen.getByRole('link', { name: 'מערכת שבועית' }))
    const monday = within(screen.getByRole('list', { name: 'יום שני' })).getAllByRole('listitem')
    expect(monday[0]).toHaveTextContent('09:00–11:00')
    expect(monday[1]).toHaveTextContent('12:00–14:00')
    expect(screen.queryByRole('heading', { name: 'יום שבת' })).not.toBeInTheDocument()
  })

  it('adds a class on the chosen day; room and building may stay empty', async () => {
    const { saved } = open('/timetable')
    await press('הוספת שיעור')
    set('יום', '4')
    set('קורס', 'la')
    set('שעת התחלה', '08:30')
    set('שעת סיום', '10:00')
    await save()
    expect(screen.getByRole('list', { name: 'יום חמישי' })).toHaveTextContent('08:30–10:00')
    expect(saved().meetings.at(-1)).toEqual({ courseId: 'la', weekday: 4, start: '08:30', end: '10:00' })
  })

  it('refuses a class that overlaps another one', async () => {
    const { raw } = open('/timetable')
    const before = raw()
    await press('הוספת שיעור')
    set('יום', '1')
    set('שעת התחלה', '10:00')
    set('שעת סיום', '12:00')
    await save()
    expect(form('שיעור חדש').getByRole('alert')).toHaveTextContent('כבר יש שיעור בשעות האלה')
    expect(raw()).toBe(before)
  })

  it('edits a class: another day, and a cleared room really disappears', async () => {
    const { saved } = open('/timetable')
    await press(/^עריכת השיעור:\s*מבני נתונים/)
    set('יום', '2')
    set('חדר (לא חובה)', '')
    await save()
    expect(screen.getByRole('list', { name: 'יום שלישי' })).toHaveTextContent('מבני נתונים')
    expect(saved().meetings[0]).toEqual({ courseId: 'ds', weekday: 2, start: '09:00', end: '11:00', building: 'B' })
  })

  it('deletes a class only after confirming', async () => {
    const { saved } = open('/courses/ds')
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await press(/^עריכת השיעור/)
    await press('מחק')
    expect(saved().meetings).toHaveLength(3)
    await press('מחק')
    expect(saved().meetings.map((meeting) => meeting.courseId)).toEqual(['la', 'os'])
  })

  it('asks for a course first when there is none', async () => {
    open('/timetable', (data) => ({ ...data, courses: [], meetings: [], exams: [], assignments: [] }))
    await press('הוספת שיעור')
    expect(form('שיעור חדש').getByText(/אין קורסים עדיין/)).toBeInTheDocument()
  })
})

describe('exams', () => {
  it('adds an exam with only a course and a date', async () => {
    const { saved } = open('/exams')
    await press('הוספת מבחן')
    set('קורס', 'os')
    set('תאריך', '2027-02-15')
    await save()
    expect(within(screen.getByRole('list', { name: 'אחר כך' })).getAllByRole('listitem')).toHaveLength(1)
    const added = saved().exams.at(-1)!
    expect(added).toEqual({ id: added.id, courseId: 'os', date: '2027-02-15' })
  })

  it('refuses an exam without a date', async () => {
    const { raw } = open('/exams')
    const before = raw()
    await press('הוספת מבחן')
    await save()
    expect(form('מבחן חדש').getByRole('alert')).toHaveTextContent('נא להזין תאריך')
    expect(raw()).toBe(before)
  })

  it('edits an exam from the course page: changes the moed and clears the time and room', async () => {
    const { saved } = open('/courses/ds')
    await press(/^עריכת המבחן/)
    set('מועד (לא חובה)', 'B')
    set('שעה (לא חובה)', '')
    set('חדר (לא חובה)', '')
    await save()
    expect(saved().exams).toEqual([{ id: 'e1', courseId: 'ds', date: '2027-02-08', moed: 'B' }])
  })

  it('an exam saved with a past date stays reachable and can be fixed', async () => {
    const { saved } = open('/exams', (data) => ({ ...data, exams: [{ id: 'e1', courseId: 'ds', date: '2026-02-08' }] }))
    expect(screen.getByRole('list', { name: 'מבחנים שעברו' })).toHaveTextContent('מבני נתונים')
    await press(/^עריכת המבחן/)
    set('תאריך', '2027-02-08')
    await save()
    expect(screen.queryByRole('list', { name: 'מבחנים שעברו' })).not.toBeInTheDocument()
    expect(saved().exams[0]!.date).toBe('2027-02-08')
  })

  it('deletes an exam only after confirming', async () => {
    const { saved } = open('/exams')
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await press(/^המבחן הבא/)
    await press('מחק')
    expect(saved().exams).toHaveLength(1)
    await press('מחק')
    expect(saved().exams).toEqual([])
  })
})

describe('semester dates', () => {
  it('changes both dates, shows them, and leaves everything else as it was', async () => {
    const { saved } = open('/timetable')
    const before = saved()
    await press(/^תאריכי הסמסטר/)
    set('היום הראשון', '2027-03-07')
    set('היום האחרון', '2027-06-25')
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^תאריכי הסמסטר/ })).toHaveTextContent('7.3.2027 עד 25.6.2027')
    expect(saved()).toEqual({ ...before, semester: { start: '2027-03-07', end: '2027-06-25' } })
  })

  it('refuses an end before the start and an empty date, and changes nothing', async () => {
    const { raw } = open('/timetable')
    const before = raw()
    await press(/^תאריכי הסמסטר/)
    set('היום הראשון', '2027-06-25')
    set('היום האחרון', '2027-03-07')
    await save()
    expect(form('תאריכי הסמסטר').getByRole('alert')).toHaveTextContent('הסמסטר חייב להסתיים אחרי שהוא מתחיל')
    set('היום האחרון', '')
    await save()
    expect(form('תאריכי הסמסטר').getByRole('alert')).toHaveTextContent('תאריך סיום לא תקין')
    expect(raw()).toBe(before)
  })
})
