// Remembers, on this phone only, how the user described their last shared pack. The description decides which courses a
// friend's import updates (packImport.ts), so typing it again slightly differently would make a second copy of every course.
import { PACK_TERMS, type CoursePack, type PackTerm } from '../domain/coursePack'
import { MAX_TEXT_LENGTH } from '../domain/limits'

export const PACK_META_KEY = 'studentdash.packMeta'

export type PackDetails = Pick<CoursePack, 'institution' | 'track' | 'year' | 'term'>

const EMPTY: PackDetails = { institution: '', track: '', year: 1, term: 'a' }

const textOr = (value: unknown): string => (typeof value === 'string' ? value.slice(0, MAX_TEXT_LENGTH) : '')

/** The last used description, or an empty one. Never throws. */
export function loadPackDetails(storage?: Storage): PackDetails {
  try {
    const raw: unknown = JSON.parse((storage ?? window.localStorage).getItem(PACK_META_KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return EMPTY
    const saved = raw as Record<string, unknown>
    const year = saved.year
    return {
      institution: textOr(saved.institution),
      track: textOr(saved.track),
      year: typeof year === 'number' && Number.isInteger(year) && year >= 1 && year <= 9 ? year : EMPTY.year,
      term: PACK_TERMS.includes(saved.term as PackTerm) ? (saved.term as PackTerm) : EMPTY.term,
    }
  } catch {
    return EMPTY
  }
}

/** Not being able to remember it is not worth an error message. */
export function savePackDetails(details: PackDetails, storage?: Storage): void {
  try {
    ;(storage ?? window.localStorage).setItem(PACK_META_KEY, JSON.stringify(details))
  } catch {
    // Storage full or blocked: the user types it again next time.
  }
}

/** The same text without stray spaces, so "מדעי  המחשב " and "מדעי המחשב" are the same track. */
export function tidyPackDetails(details: PackDetails): PackDetails {
  const tidy = (text: string): string => text.trim().replace(/\s+/g, ' ')
  return { ...details, institution: tidy(details.institution), track: tidy(details.track) }
}
