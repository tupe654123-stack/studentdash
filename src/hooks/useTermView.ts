import { useSearchParams } from 'react-router'
import { useAppData } from '../data/store'
import { isoDate } from '../domain/schedule'
import { termView, type TermId, type TermView } from '../domain/terms'
import { useNow } from './useNow'

const PARAM = 'term'

export interface ShownTerm extends TermView {
  show: (term: TermId) => void
  /** The address of another screen, on the semester that is on screen now. */
  linkTo: (path: string, term?: TermId) => string
}

/**
 * The semester on screen. The choice is part of the address, so going back returns to it, and opening a screen from the
 * menu always starts at the current semester.
 */
export function useTermView(): ShownTerm {
  const { data } = useAppData()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const view = termView(data, isoDate(now), params.get(PARAM))
  return {
    ...view,
    show: (term) => setParams(term === view.current ? {} : { [PARAM]: term }, { replace: true }),
    linkTo: (path, term = view.shown) => (term === view.current ? path : `${path}?${PARAM}=${term}`),
  }
}
