import { describe, expect, it } from 'vitest'
import { eventRuns } from './personalEvents'
import type { PersonalEvent } from './types'

const event = (date: string, title = 'שבוע פתיחה', extra: Partial<PersonalEvent> = {}): PersonalEvent => ({ id: `${title}-${date}`, title, date, ...extra })
const dates = (events: PersonalEvent[]) => eventRuns(events).map((run) => run.map(({ date }) => date))

describe('eventRuns', () => {
  it('joins the same event on days in a row, also across months and out of order', () => {
    expect(dates([event('2027-03-01'), event('2027-02-27'), event('2027-02-28')])).toEqual([['2027-02-27', '2027-02-28', '2027-03-01']])
  })

  it('keeps joining when another event falls in between', () => {
    expect(dates([event('2027-03-07'), event('2027-03-07', 'תור'), event('2027-03-08')])).toEqual([['2027-03-07', '2027-03-08'], ['2027-03-07']])
  })

  it('keeps apart days with a gap, different hours, and two copies on one day', () => {
    expect(eventRuns([event('2027-03-07'), event('2027-03-09')])).toHaveLength(2)
    expect(eventRuns([event('2027-03-07', 'א', { start: '08:00' }), event('2027-03-08', 'א', { start: '09:00' })])).toHaveLength(2)
    expect(eventRuns([event('2027-03-07'), event('2027-03-07')])).toHaveLength(2)
  })
})
