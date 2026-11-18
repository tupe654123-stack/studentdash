// One rule for "is this a link we are willing to store, show and put in a calendar file": a web address (http or https)
// with no spaces or control characters in it. A line break inside a link could add extra lines to an exported calendar file,
// and a javascript: link would run code when tapped.

/** The longest link accepted, in characters. Must equal the loader's limit (data/validate.ts MAX_URL), or a saved link could make all data unreadable. */
export const MAX_LINK_LENGTH = 2000

// Not whitespace and not a control character, after "http://" or "https://" and at least one character.
// oxlint-disable-next-line no-control-regex -- the control characters are exactly what this rule must reject
const WEB_LINK = /^https?:\/\/[^\s\u0000-\u001f\u007f]+$/i

export function isWebLink(value: string): boolean {
  return value.length <= MAX_LINK_LENGTH && WEB_LINK.test(value)
}
