// The one place where app data changes. Pure: it returns a NEW state, never edits the old one.
// To add a new kind of change (say "add assignment"), add a case to Action and to appReducer.
import { sanitizePreferences } from '../domain/preferences'
import type { AppData, Assignment, PersonalEvent, Preferences } from '../domain/types'

export type Action =
  | { type: 'toggleAssignment'; id: string }
  | { type: 'replaceAll'; data: AppData }
  | { type: 'setPreferences'; preferences: Partial<Preferences> }
  | { type: 'addAssignment'; assignment: Assignment }
  /** A key set to `undefined` removes that optional field (for example the link). */
  | { type: 'updateAssignment'; id: string; changes: Partial<Omit<Assignment, 'id'>> }
  | { type: 'deleteAssignment'; id: string }
  | { type: 'addPersonalEvent'; event: PersonalEvent }
  | { type: 'updatePersonalEvent'; id: string; changes: Partial<Omit<PersonalEvent, 'id'>> }
  | { type: 'deletePersonalEvent'; id: string }

/** A copy of `item` with `changes` applied; keys whose new value is undefined are dropped. */
function applyChanges<T extends object>(item: T, changes: Partial<T>): T {
  return Object.fromEntries(Object.entries({ ...item, ...changes }).filter(([, value]) => value !== undefined)) as T
}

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
    case 'addAssignment':
      return { ...state, assignments: [...state.assignments, action.assignment] }
    case 'updateAssignment': {
      if (!state.assignments.some((a) => a.id === action.id)) return state
      return { ...state, assignments: state.assignments.map((a) => (a.id === action.id ? applyChanges<Assignment>(a, action.changes) : a)) }
    }
    case 'deleteAssignment': {
      if (!state.assignments.some((a) => a.id === action.id)) return state
      return { ...state, assignments: state.assignments.filter((a) => a.id !== action.id) }
    }
    case 'addPersonalEvent':
      return { ...state, personalEvents: [...state.personalEvents, action.event] }
    case 'updatePersonalEvent': {
      if (!state.personalEvents.some((e) => e.id === action.id)) return state
      return { ...state, personalEvents: state.personalEvents.map((e) => (e.id === action.id ? applyChanges<PersonalEvent>(e, action.changes) : e)) }
    }
    case 'deletePersonalEvent': {
      if (!state.personalEvents.some((e) => e.id === action.id)) return state
      return { ...state, personalEvents: state.personalEvents.filter((e) => e.id !== action.id) }
    }
    case 'replaceAll':
      return action.data
  }
}
