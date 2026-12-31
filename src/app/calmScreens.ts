import { useLocation } from 'react-router'
import { useWideLayout } from '../hooks/useLayout'

/**
 * On a phone every screen has the calm look (docs/DESIGN.md section 11): content directly on the page, no orb,
 * no coloured light. Only the developer's admin screen, and the frame on a tablet, keep the glass look.
 */
const GLASS_PATHS = ['/admin']

export function useCalmFrame(): boolean {
  const { pathname } = useLocation()
  const wide = useWideLayout()
  return !wide && !GLASS_PATHS.includes(pathname)
}

/** The settings gear stands in the corner of Today. On the other calm screens that corner holds their own button. */
export function useGearHidden(): boolean {
  const { pathname } = useLocation()
  return useCalmFrame() && pathname !== '/'
}
