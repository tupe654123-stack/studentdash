import styles from './EditButton.module.css'

interface EditButtonProps {
  /** What is edited, for screen readers: "עריכת מבני נתונים". */
  label: string
  onClick: () => void
}

/** The small pencil at the end of a row. */
export function EditButton({ label, onClick }: EditButtonProps) {
  return (
    <button type="button" className={styles.edit} aria-label={label} onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </button>
  )
}
