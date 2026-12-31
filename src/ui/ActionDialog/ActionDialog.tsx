import type { ReactNode } from 'react'
import { Dialog } from '../Dialog/Dialog'
import styles from './ActionDialog.module.css'

/** One line of the window: a button, or a link that opens in a new tab. */
export type Action = { label: string; onPress: () => void } | { label: string; href: string }

interface ActionDialogProps {
  title: string
  /** A quiet line under the title. */
  details?: ReactNode
  actions: Action[]
  onClose: () => void
}

/** A window that asks what to do next, one plain line for each choice. */
export function ActionDialog({ title, details, actions, onClose }: ActionDialogProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      {details && <p className={styles.details}>{details}</p>}
      <div className={styles.actions}>
        {actions.map((action) =>
          'href' in action ? (
            <a key={action.label} className={styles.action} href={action.href} target="_blank" rel="noopener noreferrer">
              {action.label}
            </a>
          ) : (
            <button key={action.label} type="button" className={styles.action} onClick={action.onPress}>
              {action.label}
            </button>
          ),
        )}
      </div>
    </Dialog>
  )
}
