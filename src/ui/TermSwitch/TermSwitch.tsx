import type { TermView } from '../../domain/terms'
import styles from './TermSwitch.module.css'

interface TermSwitchProps {
  view: Pick<TermView, 'terms' | 'shown' | 'label'> & { show: (term: string) => void }
}

/** The names of the semesters, the one on screen in bold. Nothing at all while there is only one. */
export function TermSwitch({ view }: TermSwitchProps) {
  if (view.terms.length < 2) return null
  return (
    <div role="group" aria-label="סמסטר" className={styles.switch}>
      {view.terms.map((term) => (
        <button key={term} type="button" className={styles.term} aria-pressed={term === view.shown} onClick={() => view.show(term)}>
          {view.label(term)}
        </button>
      ))}
    </div>
  )
}
