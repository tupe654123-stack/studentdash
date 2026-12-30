import { useRef } from 'react'
import { useMotion } from '../../hooks/useAppearance'
import styles from './DoneButton.module.css'
import { playSpark } from './spark'

interface DoneButtonProps {
  done: boolean
  onToggle: () => void
}

/** The ring that marks an assignment as submitted. Marking it plays the spark (spark.ts); un-marking is quiet. */
export function DoneButton({ done, onToggle }: DoneButtonProps) {
  const ring = useRef<HTMLSpanElement>(null)
  const motion = useMotion()
  return (
    <button
      type="button"
      className={styles.button}
      aria-label={done ? 'סמן כלא הוגש' : 'סמן כהוגש'}
      onClick={() => {
        if (!done && ring.current) playSpark(ring.current, motion)
        onToggle()
      }}
    >
      <span ref={ring} className={styles.ring} data-done={done} />
    </button>
  )
}
