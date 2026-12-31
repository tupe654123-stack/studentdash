import { useState } from 'react'
import { useAppData } from '../../data/store'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { ClassMeeting } from '../../domain/types'
import { AddButton, BackLink, CalmList, CalmPage, CalmRow, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { weekdayNameByIndex } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { PlaceText } from './PlaceText'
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
  /** The open form: none, a new class (no `meeting`), or the class being edited. */
  const [editing, setEditing] = useState<{ meeting?: ClassMeeting } | null>(null)
  const [editingSemester, setEditingSemester] = useState(false)

  const classesOn = (weekday: Weekday): ClassMeeting[] =>
    data.meetings.filter((meeting) => meeting.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start))
  const days = classesOn(SATURDAY).length > 0 ? [...STUDY_DAYS, SATURDAY] : STUDY_DAYS
  const [from, to] = [data.semester.start, data.semester.end].map((date) => SHORT_DATE.format(parseLocalDate(date)))

  return (
    <CalmPage>
      <BackLink to="/courses">קורסים</BackLink>
      <AddButton label="הוספת שיעור" onClick={() => setEditing({})} />
      <CalmTitle summary="השיעורים שחוזרים כל שבוע">מערכת</CalmTitle>
      <div className={styles.week}>
        {days.map((weekday) => {
          const name = weekdayNameByIndex(weekday)
          const classes = classesOn(weekday)
          if (classes.length === 0) {
            return (
              <p key={weekday} className={styles.freeDay}>
                {name}, אין שיעורים
              </p>
            )
          }
          return (
            <CalmList key={weekday} title={name}>
              {classes.map((meeting, index) => {
                const course = courseById.get(meeting.courseId)
                return (
                  <CalmRow
                    key={meetingKey(meeting)}
                    color={course?.color ?? 'var(--p1)'}
                    title={course?.name}
                    details={(meeting.room || meeting.building) && <PlaceText room={meeting.room} building={meeting.building} />}
                    end={
                      <bdi>
                        {meeting.start}–{meeting.end}
                      </bdi>
                    }
                    action="עריכת השיעור"
                    onPress={() => setEditing({ meeting })}
                    revealIndex={2 + weekday + index}
                  />
                )
              })}
            </CalmList>
          )
        })}
      </div>
      <ul className={styles.links}>
        <CalmRow
          title="תאריכי הסמסטר"
          details={
            <>
              <bdi>{from}</bdi> עד <bdi>{to}</bdi>
            </>
          }
          onPress={() => setEditingSemester(true)}
        />
        <CalmRow title="שינויים וחופשות" arrow to="/changes" />
      </ul>
      <SampleBadge />
      {editing && <MeetingDialog {...editing} onClose={() => setEditing(null)} />}
      {editingSemester && <SemesterDialog onClose={() => setEditingSemester(false)} />}
    </CalmPage>
  )
}
