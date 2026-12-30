// The pieces every form shares: a labelled field, the room and building fields, the list of problems and the buttons.
import { useId, type ReactNode } from 'react'
import type { Building } from '../../domain/types'
import styles from './FormFields.module.css'

interface FieldProps {
  label: string
  /** Draws the control. It must put `id` on it, so the label belongs to it. */
  children: (id: string) => ReactNode
}

export function Field({ label, children }: FieldProps) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children(id)}
    </div>
  )
}

const BUILDINGS: readonly Building[] = ['A', 'B', 'C']

interface PlaceFieldsProps {
  room: string
  /** '' = no building. */
  building: Building | ''
  onRoom: (room: string) => void
  onBuilding: (building: Building | '') => void
}

/** Where a class or an exam is held. Both parts are optional. */
export function PlaceFields({ room, building, onRoom, onBuilding }: PlaceFieldsProps) {
  return (
    <div className={styles.row}>
      <Field label="חדר (לא חובה)">
        {(id) => <input id={id} dir="auto" className={styles.input} value={room} onChange={(event) => onRoom(event.target.value)} maxLength={50} />}
      </Field>
      <Field label="בניין (לא חובה)">
        {(id) => (
          <select id={id} className={styles.input} value={building} onChange={(event) => onBuilding(event.target.value as Building | '')}>
            <option value="">ללא</option>
            {BUILDINGS.map((letter) => (
              <option key={letter} value={letter}>
                {letter}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  )
}

/** What is wrong with the form. Shows nothing when all is well. */
export function Problems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null
  return (
    <ul role="alert" className={styles.error}>
      {problems.map((problem) => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  )
}

/** Save, cancel, and delete when there is something to delete. */
export function FormActions({ onClose, onDelete }: { onClose: () => void; onDelete?: () => void }) {
  return (
    <div className={styles.actions}>
      <button type="submit" className={styles.primary}>
        שמור
      </button>
      <button type="button" className={styles.secondary} onClick={onClose}>
        ביטול
      </button>
      {onDelete && (
        <button type="button" className={styles.danger} onClick={onDelete}>
          מחק
        </button>
      )}
    </div>
  )
}

/** Shown instead of a form that needs a course when there is none yet. */
export function NoCourses({ onClose }: { onClose: () => void }) {
  return (
    <>
      <p className={styles.notice}>אין קורסים עדיין. קודם מוסיפים קורס במסך "קורסים".</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onClose}>
          סגור
        </button>
      </div>
    </>
  )
}
