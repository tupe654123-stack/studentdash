import styles from './UndoNotice.module.css'

/** Names the assignment that was just marked as submitted, so a slip is seen, and takes it back with one press. */
export function UndoNotice({ title, onUndo }: { title: string; onUndo: () => void }) {
  return (
    <div role="status" className={styles.notice}>
      <span className={styles.text}>סומנה כהוגשה: {title}</span>
      <button type="button" className={styles.undo} onClick={onUndo}>
        ביטול
      </button>
    </div>
  )
}
