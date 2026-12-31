// Hebrew phrases for times and countdowns, so every screen says things the same way.
// Pure functions: easy to test, easy to reword in one place.

const WEEKDAY = new Intl.DateTimeFormat('he-IL', { weekday: 'long' })
const DATE_HEADING = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long' })

/** 1 -> "דקה", 42 -> "42 דקות", 125 -> "שעתיים ו-5 דקות". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return minutes === 1 ? 'דקה' : `${minutes} דקות`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const hoursText = hours === 1 ? 'שעה' : hours === 2 ? 'שעתיים' : `${hours} שעות`
  if (rest === 0) return hoursText
  return rest === 1 ? `${hoursText} ודקה` : `${hoursText} ו-${rest} דקות`
}

/** 0 -> "היום", 1 -> "מחר", 7 -> "בעוד 7 ימים", -1 -> "אתמול". */
export function formatDaysLeft(days: number): string {
  if (days === 0) return 'היום'
  if (days === 1) return 'מחר'
  if (days === -1) return 'אתמול'
  return days > 0 ? `בעוד ${days} ימים` : `לפני ${-days} ימים`
}

/** "יום שני" */
export function weekdayName(date: Date): string {
  return WEEKDAY.format(date)
}

/** "שני": the weekday without the word "יום", for tight spaces. */
export function weekdayShort(date: Date): string {
  return weekdayName(date).replace(/^יום /, '')
}

/** 0 = Sunday ... 6 = Saturday, as stored in ClassMeeting.weekday. -> "יום ראשון" */
export function weekdayNameByIndex(weekday: number): string {
  // 7 Jan 2024 is a Sunday, so adding the index gives the right weekday.
  return WEEKDAY.format(new Date(2024, 0, 7 + weekday))
}

/** "יום שני, 16 בנובמבר" */
export function formatDateHeading(date: Date): string {
  return DATE_HEADING.format(date)
}

/** "7 עד 12 במרץ", or "29 בינואר עד 2 בפברואר" when the months differ. */
export function formatDateRange(from: Date, to: Date): string {
  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear()
  return `${sameMonth ? from.getDate() : DAY_MONTH.format(from)} עד ${DAY_MONTH.format(to)}`
}
