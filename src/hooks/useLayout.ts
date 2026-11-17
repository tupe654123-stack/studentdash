// Which layout the screen gets: the phone layout (floating nav at the bottom) or the wide layout (side bar), for
// tablets like the iPad. Needs BOTH enough width and enough height, so a phone turned sideways keeps the phone layout.
// The same query is used by the CSS (styles/tokens.css, the nav, the dock, the shell): keep them equal.
import { useMedia } from './useMedia'

export const WIDE_LAYOUT_QUERY = '(min-width: 700px) and (min-height: 600px)'

export function useWideLayout(): boolean {
  return useMedia(WIDE_LAYOUT_QUERY)
}
