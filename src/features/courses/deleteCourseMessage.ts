import type { AppData } from '../../domain/types'

/** 1 -> "מבחן אחד", 3 -> "3 מבחנים", 0 -> nothing. */
function counted(count: number, one: string, many: string): string[] {
  if (count === 0) return []
  return [count === 1 ? one : `${count} ${many}`]
}

/** "א", "א וב", "א, ב וג". Before a digit the "ו" takes a hyphen: "ו-3". */
function joinHebrew(parts: string[]): string {
  const last = parts.at(-1) ?? ''
  if (parts.length < 2) return last
  return `${parts.slice(0, -1).join(', ')} ${/^\d/.test(last) ? 'ו-' : 'ו'}${last}`
}

/** The question asked before deleting a course: it says exactly what else disappears with it. */
export function deleteCourseMessage(data: AppData, course: { id: string; name: string }): string {
  const count = (items: ReadonlyArray<{ courseId: string }>): number => items.filter((item) => item.courseId === course.id).length
  const parts = [
    ...counted(count(data.meetings), 'שיעור שבועי אחד', 'שיעורים שבועיים'),
    ...counted(count(data.extraClasses), 'שיעור השלמה אחד', 'שיעורי השלמה'),
    ...counted(count(data.exams), 'מבחן אחד', 'מבחנים'),
    ...counted(count(data.assignments), 'מטלה אחת', 'מטלות'),
  ]
  const also = parts.length > 0 ? ` יימחקו איתו גם: ${joinHebrew(parts)}.` : ''
  return `למחוק את הקורס "${course.name}"?${also} אי אפשר לשחזר.`
}
