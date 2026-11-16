// The one place where app data changes. Pure: it returns a NEW state, never edits the old one.
// To add a new kind of change (say "add assignment"), add a case to Action and to appReducer.
import type { AppData } from '../domain/types'

export type Action =
  | { type: 'toggleAssignment'; id: string }
  | { type: 'replaceAll'; data: AppData }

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
    case 'replaceAll':
      return action.data
  }
}
