import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useAppData } from '../../data/store'
import { useWideLayout } from '../../hooks/useLayout'
import { useLinger } from '../../hooks/useLinger'
import { DaysLeft } from '../../ui/DaysLeft/DaysLeft'
import { DoneButton } from '../../ui/DoneButton/DoneButton'
import { Reveal } from '../../ui/Reveal/Reveal'
import { SampleBadge } from '../../ui/SampleBadge/SampleBadge'
import { UndoNotice } from '../../ui/UndoNotice/UndoNotice'
import { useUndo } from '../../ui/UndoNotice/useUndo'
import row from '../tasks/TaskRow.module.css'
import styles from './TodayScreen.module.css'
import { TodayDashboard } from './TodayDashboard'
import { AnimatedClock, ClassRow, WhenLabel } from './TodayParts'
import { useComingUp, useToday, type ComingItem, type TodayView } from './useToday'

function Hero({ next }: { next: TodayView['next'] }) {
  if (!next) {
    return (
      <section className={styles.hero} aria-label="השיעור הבא">
        <Reveal as="p" index={0} className={styles.kicker}>
          אין שיעורים קרובים
        </Reveal>
      </section>
    )
  }
  return (
    <section className={styles.hero} aria-label="השיעור הבא">
      <Reveal as="p" index={0} className={styles.kicker}>
        השיעור הבא, <WhenLabel next={next} />
      </Reveal>
      <Reveal as="p" index={1} className={`${styles.time} mono`}>
        <AnimatedClock start={next.meeting.start} />
      </Reveal>
      <Reveal as="h1" index={2} className={styles.course}>
        {next.course.name}
      </Reveal>
      <Reveal as="p" index={3} className={styles.place}>
        {next.meeting.room && (
          <span>
            כיתה <bdi className="mono">{next.meeting.room}</bdi>
          </span>
        )}
        {next.meeting.building && (
          <span>
            בניין <bdi className="mono">{next.meeting.building}</bdi>
          </span>
        )}
      </Reveal>
    </section>
  )
}

/** One thing that is coming up. An assignment can be marked as submitted right here; an exam only leads to its screen. */
function ComingRow({ item, index, leaving, onToggle }: { item: ComingItem; index: number; leaving: boolean; onToggle: () => void }) {
  return (
    <Reveal as="li" index={index}>
      <div className={row.row} data-leaving={leaving}>
        {item.kind === 'assignment' ? (
          <DoneButton done={item.done} onToggle={onToggle} />
        ) : (
          <span className={styles.examMark} style={{ '--c': item.color } as CSSProperties} aria-hidden="true" />
        )}
        <Link to={item.to} className={`${row.open} ${styles.comingLink}`}>
          <span className={row.text}>
            <span className={row.title} data-done={item.done}>
              {item.title}
            </span>
            <span className={row.sub}>{item.sub}</span>
          </span>
          <span className={row.due} data-urgent={item.urgent && !item.done}>
            {item.done ? 'הוגש' : <DaysLeft days={item.days} />}
          </span>
        </Link>
      </div>
    </Reveal>
  )
}

/**
 * The next few deadlines, with a short memory: an assignment that was just marked as submitted stays for a moment
 * (the spark plays, a slip can be undone) before the next one takes its place.
 */
function ComingUp({ firstIndex }: { firstIndex: number }) {
  const { dispatch } = useAppData()
  const { held, hold, release, folding, locked } = useLinger()
  const { marked, offer, clear } = useUndo()
  const items = useComingUp(held)

  const toggle = (item: ComingItem): void => {
    if (locked) return
    dispatch({ type: 'toggleAssignment', id: item.id })
    if (item.done) {
      release(item.id)
      if (marked?.id === item.id) clear()
    } else {
      hold(item.id)
      offer(item)
    }
  }
  return (
    <>
      {items.length > 0 && (
        <section className={styles.coming} aria-labelledby="coming-title">
          <h2 id="coming-title" className={styles.dayTitle}>
            בקרוב
          </h2>
          <ul className={styles.list} aria-label="בקרוב">
            {items.map((item, index) => (
              <ComingRow key={item.id} item={item} index={firstIndex + index} leaving={folding && item.done} onToggle={() => toggle(item)} />
            ))}
          </ul>
        </section>
      )}
      {marked && (
        <UndoNotice
          title={marked.title}
          onUndo={() => {
            dispatch({ type: 'toggleAssignment', id: marked.id })
            release(marked.id)
            clear()
          }}
        />
      )}
    </>
  )
}

function classesCount(count: number): string {
  return count === 1 ? 'שיעור אחד' : `${count} שיעורים`
}

/** Home screen: the next class big, the classes left today (or the next day with classes), and what is coming up. */
export function TodayScreen() {
  const today = useToday()
  const wide = useWideLayout()
  if (wide) return <TodayDashboard today={today} />
  const day = today.nextDay ?? { title: 'היום', rows: today.rows }
  const count = today.nextDay ? day.rows.length : today.classesToday

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <p className={styles.date}>{today.dateLabel}</p>
      </header>
      <Hero next={today.next} />
      <section className={styles.day} aria-labelledby="today-title">
        <div className={styles.dayHead}>
          <h2 id="today-title" className={styles.dayTitle}>{day.title}</h2>
          {count > 0 && <span className={styles.count}>{classesCount(count)}</span>}
        </div>
        {day.rows.length > 0 ? (
          <ul className={styles.list} aria-label={today.nextDay ? `שיעורים, ${day.title}` : 'שיעורי היום'}>
            {day.rows.map((item, index) => (
              <ClassRow key={`${item.meeting.courseId}-${item.meeting.start}`} index={index} plain {...item} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>{today.classesToday === 0 ? 'אין שיעורים היום' : 'אין עוד שיעורים היום'}</p>
        )}
        <ComingUp firstIndex={5 + day.rows.length} />
        <SampleBadge />
      </section>
    </div>
  )
}
