import { describe, expect, it } from 'vitest'
import { describePush } from './pushHandler'
import { encryptTitle, generateTitleKey } from './reminderCrypto'

const JERUSALEM = 'Asia/Jerusalem'
const NOW = new Date('2026-11-22T18:05:00').getTime()
const TOMORROW_2359 = new Date('2026-11-23T23:59:00').getTime()
const IN_THREE_DAYS_0830 = new Date('2026-11-25T08:30:00').getTime()

async function item(key: CryptoKey, title: string, dueUtc: number) {
  const { cipher, iv } = await encryptTitle(key, title)
  return { d: dueUtc, c: cipher, i: iv }
}

describe('describePush', () => {
  it('opens the encrypted titles with the device key and words the notification', async () => {
    const key = await generateTitleKey()
    const payload = { v: 1, items: [await item(key, 'תרגיל 2', TOMORROW_2359), await item(key, 'פרויקט', IN_THREE_DAYS_0830)], hidden: 0 }
    expect(await describePush(payload, key, NOW, JERUSALEM)).toEqual({
      title: '2 הגשות בימים הקרובים',
      body: 'תרגיל 2 — מחר 23:59\nפרויקט — בעוד 3 ימים 08:30',
    })
  })

  it('still shows the due times when there is no key (for example after reinstalling the app)', async () => {
    const key = await generateTitleKey()
    const payload = { v: 1, items: [await item(key, 'secret', TOMORROW_2359)], hidden: 0 }
    expect(await describePush(payload, undefined, NOW, JERUSALEM)).toEqual({ title: 'הגשה בימים הקרובים', body: 'הגשה — מחר 23:59' })
  })

  it('shows a generic line for a title that cannot be opened and keeps the others', async () => {
    const key = await generateTitleKey()
    const good = await item(key, 'תרגיל 2', TOMORROW_2359)
    const damaged = { ...(await item(key, 'x', IN_THREE_DAYS_0830)), c: 'AAAA' }
    const result = await describePush({ v: 1, items: [good, damaged], hidden: 0 }, key, NOW, JERUSALEM)
    expect(result.body).toBe('תרגיל 2 — מחר 23:59\nהגשה — בעוד 3 ימים 08:30')
  })

  it('adds the number of assignments that did not fit', async () => {
    const key = await generateTitleKey()
    const result = await describePush({ v: 1, items: [await item(key, 'א', TOMORROW_2359)], hidden: 4 }, key, NOW, JERUSALEM)
    expect(result.title).toBe('5 הגשות בימים הקרובים')
    expect(result.body.endsWith('ועוד 4')).toBe(true)
  })

  it.each([[undefined], [null], ['text'], [{ v: 9, items: [], hidden: 0 }], [{ v: 1, items: 'x', hidden: 0 }]])(
    'falls back to a generic message for data that is not ours (%j)',
    async (data) => {
      expect(await describePush(data, await generateTitleKey(), NOW, JERUSALEM)).toEqual({ title: 'UniDash', body: 'יש לך הגשות בקרוב' })
    },
  )

  it('shows an announcement from the developer as it was written', async () => {
    expect(await describePush({ v: 1, kind: 'announcement', title: 'גרסה חדשה', body: 'יש עדכון, סגור ופתח את האפליקציה' }, undefined, NOW, JERUSALEM)).toEqual({
      title: 'גרסה חדשה',
      body: 'יש עדכון, סגור ופתח את האפליקציה',
    })
  })

  it('shows a test notification', async () => {
    expect(await describePush({ v: 1, kind: 'test' }, undefined, NOW, JERUSALEM)).toEqual({ title: 'התראת ניסיון', body: 'ההתראות עובדות במכשיר הזה' })
  })
})

describe('describePush: new assignments', () => {
  const push = (items: unknown, hidden: unknown = 0) => describePush({ v: 1, kind: 'newAssignments', items, hidden }, undefined, NOW, JERUSALEM)

  it('names the assignments and their courses, and counts the rest', async () => {
    expect(await push([{ title: 'תרגיל 1', course: 'אלגוריתמים' }])).toEqual({ title: 'נכנסה מטלה חדשה', body: 'תרגיל 1 (אלגוריתמים)' })
    expect(await push([{ title: 'א', course: '' }], 2)).toEqual({ title: 'נכנסו 3 מטלות חדשות', body: 'א\nועוד 2' })
  })

  it('shows the generic notification for a damaged message', async () => {
    const generic = await describePush(undefined, undefined, NOW, JERUSALEM)
    for (const [items, hidden] of [[[], 0], ['x', 0], [[{ title: '' , course: '' }], 0], [[{ title: 'א', course: 'ב' }], -1]] as const) {
      expect(await push(items, hidden)).toEqual(generic)
    }
  })
})
