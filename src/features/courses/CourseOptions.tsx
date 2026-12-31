import { useTermView } from '../../hooks/useTermView'

/** The courses as the options of a select: the semester on screen first, the others under their own names. */
export function CourseOptions() {
  const { terms, shown, label, coursesOf } = useTermView()
  const option = (course: { id: string; name: string }) => (
    <option key={course.id} value={course.id}>
      {course.name}
    </option>
  )
  if (terms.length < 2) return coursesOf(shown).map(option)
  // A course of the whole year is listed once.
  const listed = new Set<string>()
  return [shown, ...terms.filter((term) => term !== shown)].map((term) => {
    const courses = coursesOf(term).filter((course) => !listed.has(course.id))
    courses.forEach((course) => listed.add(course.id))
    return (
      courses.length > 0 && (
        <optgroup key={term} label={label(term)}>
          {courses.map(option)}
        </optgroup>
      )
    )
  })
}
