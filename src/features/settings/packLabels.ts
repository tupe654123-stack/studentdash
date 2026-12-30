/** "2 שיעורים בשבוע · מבחן אחד" */
export function countsLabel(meetings: number, exams: number): string {
  const classes = meetings === 0 ? 'בלי שיעורים' : meetings === 1 ? 'שיעור אחד בשבוע' : `${meetings} שיעורים בשבוע`
  return exams === 0 ? classes : `${classes} · ${exams === 1 ? 'מבחן אחד' : `${exams} מבחנים`}`
}
