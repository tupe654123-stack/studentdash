import { useLocation } from 'react-router'
import { useWideLayout } from '../hooks/useLayout'

/**
 * Screens in the calm look (docs/DESIGN.md section 11): content directly on the page, no orb, no coloured light.
 * The other screens move here one by one. On a tablet the frame keeps the glass look everywhere.
 */
const CALM_PATHS = ['/', '/tasks']

export function useCalmFrame(): boolean {
  const { pathname } = useLocation()
  const wide = useWideLayout()
  return !wide && CALM_PATHS.includes(pathname)
}
