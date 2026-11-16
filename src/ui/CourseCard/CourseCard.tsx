import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import type { Course } from '../../domain/types'
import { inkOn } from '../color'
import styles from './CourseCard.module.css'

interface CourseCardProps {
  course: Course
  /** Under the name: usually the next meeting. */
  subtitle: ReactNode
  /** Small pill at the top: usually the nearest exam or assignment. Empty string hides it. */
  chip: string
}

/** A big card in the course's own color. Tapping it opens the course page. */
export function CourseCard({ course, subtitle, chip }: CourseCardProps) {
  const style = {
    '--c': course.color,
    '--press-scale': 1.04,
    background: course.color,
    color: inkOn(course.color),
  } as CSSProperties

  return (
    <Link to={`/courses/${course.id}`} className={`${styles.card} press`} style={style}>
      <span className={styles.top}>
        <span className={`${styles.code} mono`}>{course.code}</span>
        {chip !== '' && <span className={styles.chip}>{chip}</span>}
      </span>
      <span className={styles.bottom}>
        <span className={styles.name}>{course.name}</span>
        <span className={styles.subtitle}>{subtitle}</span>
      </span>
    </Link>
  )
}
