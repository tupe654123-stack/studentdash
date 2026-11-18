// Defaults for a new course, so the user only has to type its name: a colour that is not used yet,
// a short code made from the name, and an id. Pure: nothing here reads the clock or the data store.

/** The colours offered to courses, in the order they are given out. Hex in the form the loader accepts. */
export const COURSE_COLORS: readonly string[] = [
  '#F5C842',
  '#35D6B7',
  '#4AA3FF',
  '#FF7A8A',
  '#B48CFF',
  '#FF9F5A',
  '#7ED957',
  '#F06FD3',
  '#5ED0E8',
  '#C9A66B',
]

/** The first palette colour no course uses yet (letter case ignored); when all are used, starts over from the beginning. */
export function nextCourseColor(courses: ReadonlyArray<{ color: string }>): string {
  const used = new Set(courses.map((course) => course.color.toLowerCase()))
  const free = COURSE_COLORS.find((color) => !used.has(color.toLowerCase()))
  return free ?? COURSE_COLORS[courses.length % COURSE_COLORS.length]!
}

const MAX_CODE_LETTERS = 4
const SINGLE_WORD_LETTERS = 3
const FALLBACK_CODE = 'C'

/** `base` when free, otherwise `base2`, `base3`, ... (compared in lower case). With `alwaysNumber` the numbers start at 1: `base1`, `base2`, ... */
function uniqueWith(base: string, taken: ReadonlySet<string>, alwaysNumber = false): string {
  if (!alwaysNumber && !taken.has(base.toLowerCase())) return base
  for (let number = alwaysNumber ? 1 : 2; ; number += 1) {
    const candidate = `${base}${number}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

/**
 * A short code for a course name: the first letters of its words ("Data Structures" -> "DS", "מבני נתונים" -> "מנ"),
 * or the first three letters of a single word. Digits and punctuation are ignored. A code already used gets a number.
 */
export function suggestCourseCode(name: string, existingCodes: readonly string[]): string {
  const words = name.match(/\p{L}+/gu) ?? []
  const letters =
    words.length === 0
      ? FALLBACK_CODE
      : words.length === 1
        ? Array.from(words[0]!).slice(0, SINGLE_WORD_LETTERS).join('')
        : words.slice(0, MAX_CODE_LETTERS).map((word) => Array.from(word)[0]).join('')
  const taken = new Set(existingCodes.map((code) => code.toLowerCase()))
  return uniqueWith(letters.toUpperCase(), taken)
}

/** A plain ASCII id for a new course: the code in lower case when it is English ("ds"), otherwise c1, c2, ... Never an existing id. */
export function suggestCourseId(code: string, existingIds: readonly string[]): string {
  const taken = new Set(existingIds.map((id) => id.toLowerCase()))
  const latin = code.toLowerCase().replace(/[^a-z0-9]/g, '')
  return latin !== '' ? uniqueWith(latin, taken) : uniqueWith('c', taken, true)
}
