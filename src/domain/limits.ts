// How many items each list may hold. The loader (data/validate.ts) REFUSES a list that is longer, and then the app treats
// all saved data as unreadable. So nothing may add past these limits (the calendar import checks them).

/** Courses, class meetings and exams. */
export const MAX_LIST_ITEMS = 500

/** Assignments and personal events: these can grow with an imported calendar, and still fit comfortably in the phone's storage. */
export const MAX_USER_ITEMS = 1000

/** The longest name, title or room text. The loader (data/validate.ts) refuses longer text, so forms must not allow it. */
export const MAX_TEXT_LENGTH = 200
