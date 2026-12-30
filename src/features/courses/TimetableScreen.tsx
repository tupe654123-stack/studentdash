import { useState } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { ClassMeeting } from '../../domain/types'
import { EditButton } from '../../ui/EditButton/EditButton'
import { weekdayNameByIndex } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import styles from './Courses.module.css'
import { MeetingDialog } from './MeetingDialog'
import { SemesterDialog } from './SemesterDialog'

type Weekday = ClassMeeting['weekday']

/** Days always shown, Sunday to Friday. Saturday appears only when it has a class. */
const STUDY_DAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5]
const SATURDAY: Weekday = 6

const SHORT_DATE = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })

/** The whole week, day by day: the classes that repeat every week. Add, edit and delete them here. */
export function TimetableScreen() {
  const { data } = useAppData()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  /** The open form: none, a new class on a day, or the class being edited. */
  const [editing, setEditing] = useState<{ meeting: ClassMeeting } | { weekday: Weekday } | null>(null)
  const [editingSemester, setEditingSemester] = useState(false)

  const classesOn = (weekday: Weekday): ClassMeeting[] =>
    data.meetings.filter((meeting) => meeting.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start))
  const days = classesOn(SATURDAY).length > 0 ? [...STUDY_DAYS, SATURDAY] : STUDY_DAYS
  const [from, to] = [data.semester.start, data.semester.end].map((date) => SHORT_DATE.format(parseLocalDate(date)))

  return (
    <div className={styles.screen}>
      <Link to="/courses" className={styles.back}>
        ‹ קורסים
      </Link>
      <ScreenHeader
        kicker="השיעורים שחוזרים כל שבוע"
        title="מערכת"
        subtitle={`הסמסטר: ${from} עד ${to}`}
        action={<EditButton label="עריכת תאריכי הסמסטר" onClick={() => setEditingSemester(true)} />}
      />
      <div className={`${styles.bar} ${styles.barLow}`}>
        <Link to="/changes" className={styles.barButton}>
          שינויים וחופשות
        </Link>
      </div>
      <Sheet top={300} revealIndex={3}>
        <div className={styles.week}>
          {days.map((weekday) => {
            const name = weekdayNameByIndex(weekday)
            const classes = classesOn(weekday)
            return (
              <div key={weekday} className={styles.day}>
                <div className={styles.dayHead}>
                  <h2 className={styles.sectionTitle}>{name}</h2>
                  {classes.length === 0 && <span className={styles.dayEmpty}>אין שיעורים</span>}
                  <button type="button" className={styles.addToDay} aria-label={`הוספת שיעור ב${name}`} onClick={() => setEditing({ weekday })}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                </div>
                {classes.length > 0 && (
                  <ul className={styles.list} aria-label={name}>
                    {classes.map((meeting, index) => {
                      const course = courseById.get(meeting.courseId)
                      return (
                        <ListRow key={meetingKey(meeting)} color={course?.color ?? 'var(--p1)'} revealIndex={4 + weekday + index}>
                          <div className={styles.rowText}>
                            <span className={styles.rowName}>{course?.name}</span>
                            <span className={styles.rowSub}>
                              <bdi className="mono">
                                {meeting.start}–{meeting.end}
                              </bdi>
                              {meeting.room && (
                                <>
                                  {' · '}כיתה <bdi>{meeting.room}</bdi>
                                </>
                              )}
                              {meeting.building && (
                                <>
                                  {' · '}בניין <bdi>{meeting.building}</bdi>
                                </>
                              )}
                            </span>
                          </div>
                          <EditButton label={`עריכת ${course?.name ?? 'השיעור'}, ${name} ${meeting.start}`} onClick={() => setEditing({ meeting })} />
                        </ListRow>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
        <SampleBadge />
      </Sheet>
      {editing && <MeetingDialog {...editing} onClose={() => setEditing(null)} />}
      {editingSemester && <SemesterDialog onClose={() => setEditingSemester(false)} />}
    </div>
  )
}
