// Test helper: a calendar file shaped like the college's own page (invented courses and names). Used only by tests.
// The layout of the real file has not been verified yet: this follows what the college's calendar page shows on screen.
export interface CollegeEvent {
  course?: string
  title: string
  /** "YYYYMMDD" */
  day?: string
  /** "HHMMSS" */
  from?: string
  to?: string
}

export function collegeIcs(...events: CollegeEvent[]): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    ...events.flatMap(({ course = 'מבוא לתכנות ד"ר ישראלה ישראלי', title, day = '20261201', from = '070000', to = '090000' }, index) => [
      'BEGIN:VEVENT',
      `UID:event-${index}`,
      `SUMMARY:${course}`,
      `DTSTART:${day}T${from}`,
      `DTEND:${day}T${to}`,
      `DESCRIPTION:תאריך אחרון להגשת עבודה: ${title}\\nניתן להגיש את המטלה`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
