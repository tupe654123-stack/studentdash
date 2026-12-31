import type { ReactNode } from 'react'
import type { Assignment } from '../../domain/types'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { DoneButton } from '../../ui/DoneButton/DoneButton'
import { Reveal } from '../../ui/Reveal/Reveal'
import { collegeNote } from './collegeNote'
import { describeDue } from './describeDue'
import styles from './TaskRow.module.css'

interface TaskRowProps {
  assignment: Assignment
  /** The quiet line under the title: usually the course. */
  sub: ReactNode
  now: Date
  index: number
  /** Marked as submitted a moment ago, and folding away now. */
  leaving?: boolean
  onToggle: () => void
  onOpen: () => void
}

/** One assignment: the ring marks it as submitted, and a press anywhere else opens its actions. */
export function TaskRow({ assignment, sub, now, index, leaving = false, onToggle, onOpen }: TaskRowProps) {
  const due = describeDue(assignment, now)
  const note = collegeNote(assignment)
  return (
    <Reveal as="li" index={index}>
      <div className={styles.row} data-leaving={leaving}>
        <DoneButton done={assignment.done} onToggle={onToggle} />
        <button type="button" className={styles.open} onClick={onOpen}>
          <span className={styles.text}>
            <span className={styles.title} data-done={assignment.done}>
              {assignment.title}
            </span>
            <span className={styles.sub}>{sub}</span>
            {note && <span className={styles.note}>{note}</span>}
          </span>
          <span className={styles.due} data-urgent={due.urgent}>
            {due.days === undefined ? due.label : <DaysLeft days={due.days} />}
          </span>
        </button>
      </div>
    </Reveal>
  )
}
