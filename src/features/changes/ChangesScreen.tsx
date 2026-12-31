import { useState, type ReactNode } from 'react'
import type { Action } from '../../data/reducer'
import { useAppData } from '../../data/store'
import { isoDate } from '../../domain/schedule'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { Building } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { ActionDialog } from '../../ui/ActionDialog/ActionDialog'
import { AddButton, BackLink, CalmList, CalmPage, CalmRow, CalmTitle } from '../../ui/CalmPage/CalmPage'
import { formatDateHeading } from '../../ui/format'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { PlaceText } from '../courses/PlaceText'
import { BreakForm, ClassChangeForm, ExtraClassForm } from './ChangeForms'
import styles from './ChangesScreen.module.css'

type OpenForm = 'choose' | 'change' | 'extra' | 'break' | null

/** Upcoming items first (soonest on top), then the ones that are over. `lastDay` is the last date an item matters. */
function upcomingFirst<T>(items: T[], today: string, lastDay: (item: T) => string): T[] {
  const over = (item: T): number => (lastDay(item) < today ? 1 : 0)
  return [...items].sort((a, b) => over(a) - over(b) || lastDay(a).localeCompare(lastDay(b)))
}

/** One saved change, ready to be shown as a row. */
interface Row {
  key: string
  color: string
  title: string
  when: ReactNode
  /** What changed: cancelled, or the other place. */
  what?: ReactNode
  /** Said in the browser's confirmation before it is deleted. */
  question: string
  remove: Action
}

/** One-time changes to the timetable: a cancelled class, another room for one day, makeup classes and holidays. */
export function ChangesScreen() {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const [form, setForm] = useState<OpenForm>(null)
  /** The saved change whose window is open. */
  const [chosen, setChosen] = useState<Row | null>(null)
  const close = () => setForm(null)
  const today = isoDate(now)
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const heading = (iso: string) => formatDateHeading(parseLocalDate(iso))

  const exceptions = upcomingFirst(data.exceptions, today, (item) => item.date)
  const extras = upcomingFirst(data.extraClasses, today, (item) => item.date)
  const breaks = upcomingFirst(data.breaks, today, (item) => item.to)

  const place = (item: { room?: string; building?: Building }) =>
    (item.room || item.building) && <PlaceText room={item.room} building={item.building} />
  const course = (id: string) => ({ color: courseById.get(id)?.color ?? 'var(--p1)', title: courseById.get(id)?.name ?? '' })

  const sections: { title: string; rows: Row[] }[] = [
    {
      title: 'שינויים בשיעורים',
      rows: exceptions.map((item) => ({
        ...course(item.courseId),
        key: `${meetingKey(item)}|${item.date}`,
        when: (
          <>
            {heading(item.date)}, <bdi>{item.start}</bdi>
          </>
        ),
        what: item.kind === 'cancelled' ? 'בוטל' : place(item),
        question: 'למחוק את השינוי? השיעור יחזור להיות כרגיל.',
        remove: { type: 'deleteException', courseId: item.courseId, weekday: item.weekday, start: item.start, date: item.date },
      })),
    },
    {
      title: 'שיעורי השלמה',
      rows: extras.map((item) => ({
        ...course(item.courseId),
        key: item.id,
        when: (
          <>
            {heading(item.date)},{' '}
            <bdi>
              {item.start}–{item.end}
            </bdi>
          </>
        ),
        what: place(item),
        question: 'למחוק את שיעור ההשלמה?',
        remove: { type: 'deleteExtraClass', id: item.id },
      })),
    },
    {
      title: 'חופשות',
      rows: breaks.map((item) => ({
        key: `${item.from}|${item.to}`,
        color: 'var(--p1)',
        title: item.label,
        when: item.from === item.to ? heading(item.from) : `${heading(item.from)} עד ${heading(item.to)}`,
        question: 'למחוק את החופשה? השיעורים בתאריכים האלה יחזרו.',
        remove: { type: 'deleteBreak', from: item.from, to: item.to },
      })),
    },
  ]
  const shown = sections.filter((section) => section.rows.length > 0)

  return (
    <CalmPage>
      <BackLink to="/timetable">מערכת</BackLink>
      <AddButton label="הוספה" onClick={() => setForm('choose')} />
      <CalmTitle summary="לפעם אחת, בלי לשנות את המערכת הקבועה">שינויים וחופשות</CalmTitle>
      {shown.length === 0 && <p className={styles.empty}>אין שינויים</p>}
      {shown.map((section) => (
        <CalmList key={section.title} title={section.title}>
          {section.rows.map((row, index) => (
            <CalmRow key={row.key} color={row.color} title={row.title} details={row.when} end={row.what} onPress={() => setChosen(row)} revealIndex={2 + index} />
          ))}
        </CalmList>
      ))}
      <SampleBadge />

      {chosen && (
        <ActionDialog
          title={chosen.title}
          details={chosen.when}
          actions={[
            {
              label: 'מחיקה',
              onPress: () => {
                if (!window.confirm(chosen.question)) return
                dispatch(chosen.remove)
                setChosen(null)
              },
            },
          ]}
          onClose={() => setChosen(null)}
        />
      )}
      {form === 'choose' && (
        <ActionDialog
          title="מה להוסיף?"
          actions={[
            { label: 'ביטול או חדר', onPress: () => setForm('change') },
            { label: 'שיעור השלמה', onPress: () => setForm('extra') },
            { label: 'חופשה', onPress: () => setForm('break') },
          ]}
          onClose={close}
        />
      )}
      {form === 'change' && (
        <ClassChangeForm
          data={data}
          now={now}
          onClose={close}
          onSave={(exception) => {
            dispatch({ type: 'addException', exception })
            close()
          }}
        />
      )}
      {form === 'extra' && (
        <ExtraClassForm
          data={data}
          onClose={close}
          onSave={(extraClass) => {
            dispatch({ type: 'addExtraClass', extraClass })
            close()
          }}
        />
      )}
      {form === 'break' && (
        <BreakForm
          data={data}
          onClose={close}
          onSave={(period) => {
            dispatch({ type: 'addBreak', break: period })
            close()
          }}
        />
      )}
    </CalmPage>
  )
}
