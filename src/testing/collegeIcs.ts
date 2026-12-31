// Test helper: a calendar file shaped like the college's own page (invented courses and names). Used only by tests.
// The DESCRIPTION line follows one real line of the college's file (the name, a full stop and the status, with no space or line break).
// The rest follows what the college's calendar page shows on screen.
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
      `DESCRIPTION:תאריך אחרון להגשת עבודה: ${title}.ניתן להגיש את המטלה`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** The same class on several dates ("YYYYMMDD"), each as an event of its own. */
export function classEventsIcs(course: string, days: string[], from = '100000', to = '120000', extra: string[] = []): string[] {
  return days.map((day) => ['BEGIN:VEVENT', `UID:class-${course}-${day}-${from}`, `SUMMARY:${course}`, `DTSTART:${day}T${from}`, `DTEND:${day}T${to}`, ...extra, 'END:VEVENT'].join('\r\n'))
}

/** Puts ready events into a calendar made by collegeIcs. */
export const withEvents = (calendar: string, events: string[]): string => calendar.replace('END:VCALENDAR', [...events, 'END:VCALENDAR'].join('\r\n'))
