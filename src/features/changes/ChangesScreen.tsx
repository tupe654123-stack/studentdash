import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { isoDate } from '../../domain/schedule'
import { parseLocalDate } from '../../domain/time'
import { meetingKey } from '../../domain/timetableRules'
import type { Building } from '../../domain/types'
import { useNow } from '../../hooks/useNow'
import { formatDateHeading } from '../../ui/format'
import { ListRow } from '../../ui/ListRow/ListRow'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { ScreenHeader } from '../../ui/ScreenHeader/ScreenHeader'
import { Sheet } from '../../ui/Sheet/Sheet'
import courseStyles from '../courses/Courses.module.css'
import listStyles from '../tasks/TasksScreen.module.css'
import { BreakForm, ClassChangeForm, ExtraClassForm } from './ChangeForms'
import styles from './ChangesScreen.module.css'

type OpenForm = 'change' | 'extra' | 'break' | null

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </svg>
  )
}

/** "כיתה 305 · בניין C", with whichever of the two is known. */
function Place({ room, building }: { room?: string; building?: Building }) {
  return (
    <>
      {room && (
        <>
          כיתה <bdi>{room}</bdi>
        </>
      )}
      {room && building && ' · '}
      {building && (
        <>
          בניין <bdi>{building}</bdi>
        </>
      )}
    </>
  )
}

/** Upcoming items first (soonest on top), then the ones that are over. `lastDay` is the last date an item matters. */
function upcomingFirst<T>(items: T[], today: string, lastDay: (item: T) => string): T[] {
  const over = (item: T): number => (lastDay(item) < today ? 1 : 0)
  return [...items].sort((a, b) => over(a) - over(b) || lastDay(a).localeCompare(lastDay(b)))
}

function Section({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <>
      <h2 className={listStyles.sectionTitle}>{title}</h2>
      {children.length > 0 ? (
        <ul className={listStyles.list} aria-label={title}>
          {children}
        </ul>
      ) : (
        <p className={listStyles.empty}>{empty}</p>
      )}
    </>
  )
}

interface ChangeRowProps {
  color: string
  index: number
  title: string
  /** The spoken name of the delete button. */
  deleteLabel: string
  onDelete: () => void
  children: ReactNode
}

function ChangeRow({ color, index, title, deleteLabel, onDelete, children }: ChangeRowProps) {
  return (
    <ListRow color={color} revealIndex={4 + index}>
      <div className={listStyles.text}>
        <span className={listStyles.title}>{title}</span>
        {children}
      </div>
      <button type="button" className={listStyles.edit} aria-label={deleteLabel} onClick={onDelete}>
        <TrashIcon />
      </button>
    </ListRow>
  )
}

/** One-time changes to the timetable: a cancelled class, another room for one day, makeup classes and holidays. */
export function ChangesScreen() {
  const { data, dispatch } = useAppData()
  const now = useNow()
  const [form, setForm] = useState<OpenForm>(null)
  const close = () => setForm(null)
  const today = isoDate(now)
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const heading = (iso: string) => formatDateHeading(parseLocalDate(iso))

  const exceptions = upcomingFirst(data.exceptions, today, (item) => item.date)
  const extras = upcomingFirst(data.extraClasses, today, (item) => item.date)
  const breaks = upcomingFirst(data.breaks, today, (item) => item.to)

  return (
    <div className={listStyles.screen}>
      <Link to="/courses" className={courseStyles.back}>
        ‹ קורסים
      </Link>
      <ScreenHeader kicker="לפעם אחת" title="שינויים וחופשות" />
      <div className={styles.addBar}>
        <button type="button" className={listStyles.add} onClick={() => setForm('change')}>
          ביטול או חדר
        </button>
        <button type="button" className={listStyles.add} onClick={() => setForm('extra')}>
          שיעור השלמה
        </button>
        <button type="button" className={listStyles.add} onClick={() => setForm('break')}>
          חופשה
        </button>
      </div>
      <Sheet top={300} revealIndex={3}>
        <Section title="שינויים בשיעורים" empty="אין שינויים">
          {exceptions.map((item, index) => {
            const course = courseById.get(item.courseId)
            const name = course?.name ?? ''
            return (
              <ChangeRow
                key={`${meetingKey(item)}|${item.date}`}
                color={course?.color ?? 'var(--p1)'}
                index={index}
                title={name}
                deleteLabel={`מחיקת השינוי: ${name}, ${heading(item.date)}`}
                onDelete={() => {
                  if (!window.confirm('למחוק את השינוי? השיעור יחזור להיות כרגיל.')) return
                  dispatch({ type: 'deleteException', courseId: item.courseId, weekday: item.weekday, start: item.start, date: item.date })
                }}
              >
                <span className={listStyles.due}>
                  {heading(item.date)}, <bdi className="mono">{item.start}</bdi>
                </span>
                <span className={listStyles.due} data-urgent={item.kind === 'cancelled'}>
                  {item.kind === 'cancelled' ? 'בוטל' : <Place room={item.room} building={item.building} />}
                </span>
              </ChangeRow>
            )
          })}
        </Section>
        <Section title="שיעורי השלמה" empty="אין שיעורי השלמה">
          {extras.map((item, index) => {
            const course = courseById.get(item.courseId)
            const name = course?.name ?? ''
            return (
              <ChangeRow
                key={item.id}
                color={course?.color ?? 'var(--p1)'}
                index={exceptions.length + index}
                title={name}
                deleteLabel={`מחיקת שיעור ההשלמה: ${name}, ${heading(item.date)}`}
                onDelete={() => {
                  if (window.confirm('למחוק את שיעור ההשלמה?')) dispatch({ type: 'deleteExtraClass', id: item.id })
                }}
              >
                <span className={listStyles.due}>
                  {heading(item.date)},{' '}
                  <bdi className="mono">
                    {item.start}-{item.end}
                  </bdi>
                </span>
                {(item.room || item.building) && (
                  <span className={listStyles.due}>
                    <Place room={item.room} building={item.building} />
                  </span>
                )}
              </ChangeRow>
            )
          })}
        </Section>
        <Section title="חופשות" empty="אין חופשות">
          {breaks.map((item, index) => (
            <ChangeRow
              key={`${item.from}|${item.to}|${item.label}`}
              color="var(--p1)"
              index={exceptions.length + extras.length + index}
              title={item.label}
              deleteLabel={`מחיקת החופשה: ${item.label}`}
              onDelete={() => {
                if (window.confirm('למחוק את החופשה? השיעורים בתאריכים האלה יחזרו.')) dispatch({ type: 'deleteBreak', from: item.from, to: item.to })
              }}
            >
              <span className={listStyles.due}>{item.from === item.to ? heading(item.from) : `${heading(item.from)} עד ${heading(item.to)}`}</span>
            </ChangeRow>
          ))}
        </Section>
        <SampleBadge />
      </Sheet>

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
    </div>
  )
}
