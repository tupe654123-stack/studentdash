import { describe, expect, it } from 'vitest'
import { SAMPLE_DATA } from '../../data/sampleData'
import { deleteCourseMessage } from './deleteCourseMessage'

const course = { id: 'ds', name: 'מבני נתונים' }

describe('deleteCourseMessage', () => {
  it('lists what is deleted with the course, and only what belongs to it', () => {
    expect(deleteCourseMessage(SAMPLE_DATA, course)).toBe(
      'למחוק את הקורס "מבני נתונים"? יימחקו איתו גם: שיעור שבועי אחד, מבחן אחד ומטלה אחת. אי אפשר לשחזר.',
    )
  })

  it('counts several items, with a hyphen before a digit', () => {
    const exam = SAMPLE_DATA.exams[0]!
    const data = { ...SAMPLE_DATA, assignments: [], exams: [exam, { ...exam, id: 'e2' }] }
    expect(deleteCourseMessage(data, course)).toContain('שיעור שבועי אחד ו-2 מבחנים.')
  })

  it('says nothing about other items when the course is empty', () => {
    const data = { ...SAMPLE_DATA, meetings: [], exams: [], assignments: [] }
    expect(deleteCourseMessage(data, course)).toBe('למחוק את הקורס "מבני נתונים"? אי אפשר לשחזר.')
  })
})
