import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { encodePackText } from '../../data/packText'
import { STORAGE_KEY } from '../../data/storage'
import type { CoursePack } from '../../domain/coursePack'
import { d } from '../../domain/fixtures'
import type { AppData } from '../../domain/types'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { storageWith } from '../../testing/storageWith'
import { PackExportCard } from './PackExportCard'
import { PackImportCard } from './PackImportCard'

const now = d(2026, 11, 16, 8, 18)
const saved = (storage: Storage): AppData => JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
const button = (name: string) => screen.getByRole('button', { name })

const sender = () =>
  storageWith((data) => ({
    ...data,
    personalEvents: [{ id: 'p1', title: 'אירוע סודי', date: '2026-11-20' }],
    breaks: [
      { from: '2026-12-06', to: '2026-12-14', label: 'חנוכה' },
      { from: '2026-12-20', to: '2026-12-22', label: 'חופשה פרטית' },
    ],
  }))

/** Fills in the export card on one "phone" and returns the text it offers. */
async function exportText(storage: Storage): Promise<string> {
  renderScreen(<PackExportCard revealIndex={0} />, { now, storage })
  if ((screen.getByLabelText('מוסד לימודים') as HTMLInputElement).value === '') {
    await userEvent.type(screen.getByLabelText('מוסד לימודים'), 'המכללה')
    await userEvent.type(screen.getByLabelText('מסלול'), 'מדעי המחשב')
  }
  if (screen.queryByRole('checkbox', { name: 'חנוכה' })) await userEvent.click(screen.getByRole('checkbox', { name: 'חנוכה' }))
  await userEvent.click(button('הכנת חבילה לשיתוף'))
  const text = ((await screen.findByLabelText('הטקסט לשליחה')) as HTMLTextAreaElement).value
  cleanup()
  return text
}

async function openPack(text: string, storage: Storage): Promise<void> {
  renderScreen(<PackImportCard revealIndex={0} />, { now, storage })
  await userEvent.click(screen.getByLabelText('טקסט החבילה'))
  await userEvent.paste(text)
  await userEvent.click(button('בדיקת החבילה'))
}

async function packText(pack: CoursePack): Promise<string> {
  const result = await encodePackText(pack)
  if (!result.ok) throw new Error(result.errors.join())
  return result.text
}

const GROUPS: CoursePack = {
  v: 1,
  kind: 'course-pack',
  institution: 'המכללה',
  track: 'מדעי המחשב',
  year: 2,
  term: 'b',
  title: 'חבילה עם קבוצות',
  version: 1,
  semester: { start: '2027-02-21', end: '2027-06-25' },
  breaks: [],
  courses: [{ key: 'al', name: 'אלגוריתמים', code: 'AL', color: '#F5C842' }],
  meetings: [
    { course: 'al', weekday: 5, start: '08:00', end: '09:00', room: '11', group: 'תרגול 1' },
    { course: 'al', weekday: 5, start: '08:00', end: '09:00', room: '12', group: 'תרגול 2' },
  ],
  exams: [],
}

describe('sharing a course pack', () => {
  it('a pack exported on one phone imports on another, and nothing personal travels with it', async () => {
    const from = sender()
    const text = await exportText(from)
    const to = memoryStorage()
    await openPack(text, to)
    await userEvent.click(await screen.findByRole('button', { name: 'הוספת הקורסים המסומנים' }))

    const [mine, theirs] = [saved(from), saved(to)]
    expect(theirs.isSample).toBe(false)
    expect(theirs.courses.map((course) => course.name)).toEqual(mine.courses.map((course) => course.name))
    const places = (data: AppData) => data.meetings.map(({ weekday, start, end, room, building }) => ({ weekday, start, end, room, building }))
    expect(places(theirs)).toEqual(places(mine))
    expect(theirs.exams.map((exam) => exam.date)).toEqual(mine.exams.map((exam) => exam.date))
    expect(theirs.semester).toEqual(mine.semester)
    expect(theirs.assignments).toEqual([])
    expect(theirs.personalEvents).toEqual([])
    expect(theirs.breaks.map((item) => item.label)).toEqual(['חנוכה'])
  })

  it('importing it a second time updates instead of adding copies', async () => {
    const text = await exportText(sender())
    const to = memoryStorage()
    await openPack(text, to)
    await userEvent.click(await screen.findByRole('button', { name: 'הוספת הקורסים המסומנים' }))
    const once = saved(to)
    cleanup()
    await openPack(text, to)
    await userEvent.click(await screen.findByRole('button', { name: 'הוספת הקורסים המסומנים' }))
    expect(screen.getByRole('status')).toHaveTextContent(`עודכנו ${once.courses.length} קורסים`)
    expect(saved(to)).toEqual(once)
  })
})

describe('PackExportCard', () => {
  it('does not share sample data', () => {
    renderScreen(<PackExportCard revealIndex={0} />, { now })
    expect(screen.getByText(/נתוני דוגמה/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'הכנת חבילה לשיתוף' })).not.toBeInTheDocument()
  })

  it('needs the details and at least one course, and drops the old text after a change', async () => {
    renderScreen(<PackExportCard revealIndex={0} />, { now, storage: storageWith((data) => data) })
    expect(button('הכנת חבילה לשיתוף')).toBeDisabled()
    await userEvent.type(screen.getByLabelText('מוסד לימודים'), 'המכללה')
    await userEvent.type(screen.getByLabelText('מסלול'), 'מדעי המחשב')
    await userEvent.click(button('הכנת חבילה לשיתוף'))
    expect(await screen.findByLabelText('הטקסט לשליחה')).toBeInTheDocument()
    for (const box of screen.getAllByRole('checkbox')) await userEvent.click(box)
    expect(screen.queryByLabelText('הטקסט לשליחה')).not.toBeInTheDocument()
    expect(button('הכנת חבילה לשיתוף')).toBeDisabled()
  })

  it('remembers the details for next time', async () => {
    const storage = sender()
    await exportText(storage)
    renderScreen(<PackExportCard revealIndex={0} />, { now, storage })
    expect(screen.getByLabelText('מוסד לימודים')).toHaveValue('המכללה')
  })

  it('refuses to share a course whose name holds a link', async () => {
    const storage = storageWith((data) => ({ ...data, courses: data.courses.map((course, index) => (index === 0 ? { ...course, name: 'https://a.example' } : course)) }))
    renderScreen(<PackExportCard revealIndex={0} />, { now, storage })
    await userEvent.type(screen.getByLabelText('מוסד לימודים'), 'המכללה')
    await userEvent.type(screen.getByLabelText('מסלול'), 'מדעי המחשב')
    await userEvent.click(button('הכנת חבילה לשיתוף'))
    expect(await screen.findByRole('alert')).toHaveTextContent('קישורים')
  })

  it('copies the text', async () => {
    const user = userEvent.setup()
    renderScreen(<PackExportCard revealIndex={0} />, { now, storage: storageWith((data) => data) })
    await user.type(screen.getByLabelText('מוסד לימודים'), 'המכללה')
    await user.type(screen.getByLabelText('מסלול'), 'מדעי המחשב')
    await user.click(button('הכנת חבילה לשיתוף'))
    const text = ((await screen.findByLabelText('הטקסט לשליחה')) as HTMLTextAreaElement).value
    await user.click(button('העתקת הטקסט'))
    expect(await screen.findByText(/הועתק/)).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(text)
  })
})

describe('PackImportCard', () => {
  it('changes nothing for text that is not a pack', async () => {
    const storage = storageWith((data) => data)
    const before = storage.getItem(STORAGE_KEY)
    await openPack('שלום', storage)
    expect(await screen.findByRole('alert')).toHaveTextContent('שום דבר לא השתנה')
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('asks for a practice group and adds only the classes of that group', async () => {
    const storage = memoryStorage()
    await openPack(await packText(GROUPS), storage)
    await userEvent.click(await screen.findByRole('button', { name: 'הוספת הקורסים המסומנים' }))
    expect(screen.getByRole('alert')).toHaveTextContent('נא לבחור קבוצה')
    await userEvent.selectOptions(screen.getByLabelText('קבוצה: אלגוריתמים'), 'תרגול 2')
    await userEvent.click(button('הוספת הקורסים המסומנים'))
    expect(saved(storage).meetings.map((item) => item.room)).toEqual(['12'])
  })

  it('keeps real data, and changes the semester dates only when ticked', async () => {
    const storage = storageWith((data) => data)
    const before = saved(storage)
    await openPack(await packText(GROUPS), storage)
    await userEvent.selectOptions(await screen.findByLabelText('קבוצה: אלגוריתמים'), 'תרגול 1')
    await userEvent.click(button('הוספת הקורסים המסומנים'))
    expect(saved(storage).semester).toEqual(before.semester)
    expect(saved(storage).assignments).toEqual(before.assignments)
    expect(saved(storage).courses).toHaveLength(before.courses.length + 1)
    cleanup()
    await openPack(await packText(GROUPS), storage)
    await userEvent.selectOptions(await screen.findByLabelText('קבוצה: אלגוריתמים'), 'תרגול 1')
    await userEvent.click(screen.getByRole('checkbox', { name: /תאריכי הסמסטר/ }))
    await userEvent.click(button('הוספת הקורסים המסומנים'))
    expect(saved(storage).semester).toEqual(GROUPS.semester)
  })

  it('leaves a course the student already typed in by hand unticked', async () => {
    const text = await exportText(sender())
    const storage = storageWith((data) => data)
    await openPack(text, storage)
    await screen.findByRole('button', { name: 'הוספת הקורסים המסומנים' })
    for (const course of saved(storage).courses) expect(screen.getByRole('checkbox', { name: course.name })).not.toBeChecked()
    expect(button('הוספת הקורסים המסומנים')).toBeDisabled()
  })
})
