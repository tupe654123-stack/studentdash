// The one place where app data changes. Pure: it returns a NEW state, never edits the old one.
// To add a new kind of change (say "add assignment"), add a case to Action and to appReducer.
import { sanitizePreferences } from '../domain/preferences'
import type { AppData, Preferences } from '../domain/types'

export type Action =
  | { type: 'toggleAssignment'; id: string }
  | { type: 'replaceAll'; data: AppData }
  | { type: 'setPreferences'; preferences: Partial<Preferences> }

export function appReducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case 'toggleAssignment': {
      if (!state.assignments.some((assignment) => assignment.id === action.id)) return state
      return {
        ...state,
        assignments: state.assignments.map((assignment) =>
          assignment.id === action.id ? { ...assignment, done: !assignment.done } : assignment,
        ),
      }
    }
    case 'setPreferences':
      // Merge, then sanitise: invalid values are replaced and a stale custom colour is dropped.
      return { ...state, preferences: sanitizePreferences({ ...state.preferences, ...action.preferences }) }
    case 'replaceAll':
      return action.data
  }
}
