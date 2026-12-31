import type { Exam } from '../../domain/types'
import styles from './ExamDetails.module.css'

const MOED_LABEL = { A: 'מועד א׳', B: 'מועד ב׳' } as const

/** "09:00 · מועד א׳ · כיתה 204 · בניין B", with only the parts that are known. */
export function ExamDetails({ exam }: { exam: Exam }) {
  return (
    <span className={styles.parts}>
      {exam.start && <bdi>{exam.start}</bdi>}
      {exam.moed && <span>{MOED_LABEL[exam.moed]}</span>}
      {exam.room && (
        <span>
          כיתה <bdi>{exam.room}</bdi>
        </span>
      )}
      {exam.building && (
        <span>
          בניין <bdi>{exam.building}</bdi>
        </span>
      )}
    </span>
  )
}
