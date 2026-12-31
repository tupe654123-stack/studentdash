import { useState } from 'react'
import { useAppData } from '../../data/store'
import { weeklyFromCalendar } from '../../domain/schedule'
import { termsOfSemester } from '../../domain/terms'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { ClassMeeting } from '../../domain/types'
import { useTermView } from '../../hooks/useTermView'
import { AddButton, BackLink, CalmList, CalmPage, CalmRow, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { weekdayNameByIndex } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { TermSwitch } from '../../ui/TermSwitch/TermSwitch'
import { PlaceText } from './PlaceText'
import styles from './Courses.module.css'
import { MeetingDialog } from './MeetingDialog'
import { SemesterDialog } from './SemesterDialog'

type Weekday = ClassMeeting['weekday']

/** Days always shown, Sunday to Friday. Saturday appears only when it has a class. */
const STUDY_DAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5]
const SATURDAY: Weekday = 6

const SHORT_DATE = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })

/**
 * The whole week of one semester, day by day: the classes that repeat every week. Add, edit and delete them here.
 * A course without weekly classes shows the ones of the college calendar, which cannot be edited.
 */
export function TimetableScreen() {
  const { data } = useAppData()
  const term = useTermView()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  /** The open form: none, a new class (no `meeting`), or the class being edited. */
  const [editing, setEditing] = useState<{ meeting?: ClassMeeting } | null>(null)
  const [editingSemester, setEditingSemester] = useState(false)

  const shownIds = new Set(term.courses.map((course) => course.id))
  const typed = data.meetings.filter((meeting) => shownIds.has(meeting.courseId))
  const typedIds = new Set(typed.map((meeting) => meeting.courseId))
  const fromCalendar = weeklyFromCalendar(data.calendarClasses ?? [], term.shown).filter((meeting) => shownIds.has(meeting.courseId) && !typedIds.has(meeting.courseId))
  const classesOn = (weekday: Weekday): ClassMeeting[] =>
    [...typed, ...fromCalendar].filter((meeting) => meeting.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start))
  const days = classesOn(SATURDAY).length > 0 ? [...STUDY_DAYS, SATURDAY] : STUDY_DAYS
  // The dates belong to one semester. While another one is on screen, the row says whose dates they are.
  const datesTerm = termsOfSemester(data.semester).find((candidate) => candidate === term.shown) ?? termsOfSemester(data.semester)[0]
  const [from, to] = [data.semester.start, data.semester.end].map((date) => SHORT_DATE.format(parseLocalDate(date)))

  return (
    <CalmPage>
      <BackLink to={term.linkTo('/courses')}>קורסים</BackLink>
      <AddButton label="הוספת שיעור" onClick={() => setEditing({})} />
      <CalmTitle summary="השיעורים שחוזרים כל שבוע">מערכת</CalmTitle>
      <TermSwitch view={term} />
      <div key={term.shown} className={styles.week}>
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
                    {...(typed.includes(meeting) && { action: 'עריכת השיעור', onPress: () => setEditing({ meeting }) })}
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
          title={datesTerm === undefined || datesTerm === term.shown ? 'תאריכי הסמסטר' : `תאריכי ${term.label(datesTerm)}`}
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
      {editing && <MeetingDialog {...editing} courseId={term.courses[0]?.id} onClose={() => setEditing(null)} />}
      {editingSemester && <SemesterDialog onClose={() => setEditingSemester(false)} />}
    </CalmPage>
  )
}
