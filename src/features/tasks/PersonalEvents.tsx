import { useState } from 'react'
import { eventRuns } from '../../domain/personalEvents'
import { calendarDaysBetween, parseLocalDate } from '../../domain/time'
import type { PersonalEvent } from '../../domain/types'
import { ActionDialog } from '../../ui/ActionDialog/ActionDialog'
import { Chevron } from '../../ui/Chevron/Chevron'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { formatDateHeading, formatDateRange } from '../../ui/format'
import row from './TaskRow.module.css'
import styles from './TasksScreen.module.css'

/** How many events are shown before "more" is pressed. */
const SHOWN = 3

function Hours({ event }: { event: PersonalEvent }) {
  if (!event.start) return <>כל היום</>
  return (
    <bdi className="mono">
      {event.start}
      {event.end && `-${event.end}`}
    </bdi>
  )
}

/** "עוד 5 אירועים", or "2 אירועים שעברו" when only past ones are left to show. */
function moreLabel(hidden: number, onlyPast: boolean): string {
  if (onlyPast) return hidden === 1 ? 'אירוע אחד שעבר' : `${hidden} אירועים שעברו`
  return hidden === 1 ? 'עוד אירוע אחד' : `עוד ${hidden} אירועים`
}

interface PersonalEventsProps {
  events: PersonalEvent[]
  now: Date
  onEdit: (id: string) => void
}

/** The personal events: the nearest few, one line each. Later and past ones open below them. */
export function PersonalEvents({ events, now, onEdit }: PersonalEventsProps) {
  const [showAll, setShowAll] = useState(false)
  /** The event of several days whose days are being shown, by the id of its first day. */
  const [picked, setPicked] = useState<string | null>(null)
  if (events.length === 0) return null

  const runs = eventRuns(events)
  const daysTo = (event: PersonalEvent): number => calendarDaysBetween(now, parseLocalDate(event.date))
  const ahead = runs.filter((run) => daysTo(run[run.length - 1]!) >= 0)
  const past = runs.filter((run) => !ahead.includes(run)).reverse()
  const hidden = Math.max(0, ahead.length - SHOWN) + past.length
  const pickedRun = runs.find((run) => run[0]!.id === picked)

  return (
    <section className={styles.events} aria-labelledby="events-title">
      <h2 id="events-title" className={styles.sectionTitle}>
        אירועים אישיים
      </h2>
      <ul className={styles.eventList} aria-label="אירועים אישיים">
        {(showAll ? [...ahead, ...past] : ahead.slice(0, SHOWN)).map((run) => {
          const first = run[0]!
          const last = run[run.length - 1]!
          const days = daysTo(first)
          return (
            <li key={first.id}>
              <button type="button" className={row.open} onClick={() => (run.length > 1 ? setPicked(first.id) : onEdit(first.id))}>
                <span className={row.text}>
                  <span className={row.title}>{first.title}</span>
                  <span className={row.sub}>
                    {run.length > 1 ? (
                      formatDateRange(parseLocalDate(first.date), parseLocalDate(last.date))
                    ) : (
                      <>
                        {formatDateHeading(parseLocalDate(first.date))} · <Hours event={first} />
                      </>
                    )}
                  </span>
                </span>
                <span className={row.due}>
                  {/* An event that already started and is not over is on today. */}
                  <DaysLeft days={days < 0 && daysTo(last) >= 0 ? 0 : days} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {hidden > 0 && (
        <button type="button" className={styles.fold} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          <span>{showAll ? 'פחות אירועים' : moreLabel(hidden, ahead.length <= SHOWN)}</span>
          <Chevron open={showAll} />
        </button>
      )}
      {pickedRun && (
        <ActionDialog
          title={pickedRun[0]!.title}
          details={
            <>
              <Hours event={pickedRun[0]!} />
              {pickedRun[0]!.note && ` · ${pickedRun[0]!.note}`}
            </>
          }
          actions={pickedRun.map((event) => ({
            label: formatDateHeading(parseLocalDate(event.date)),
            onPress: () => {
              setPicked(null)
              onEdit(event.id)
            },
          }))}
          onClose={() => setPicked(null)}
        />
      )}
    </section>
  )
}
