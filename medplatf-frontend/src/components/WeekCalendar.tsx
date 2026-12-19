import { addWeeks, eachDayOfInterval, endOfWeek, format, isSameDay, isToday, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { Appointment } from '../lib/types'
import { STATUS_LABEL } from './AppointmentBits'
import { Button, IconButton } from './ui'

const DOT = { SCHEDULED: 'bg-lagoon', COMPLETED: 'bg-ink-soft', CANCELLED: 'bg-rose' } as const

/** A Monday-to-Sunday view. On a phone the days stack, and only days with visits show. */
export function WeekCalendar({ appointments, label }: {
  appointments: Appointment[]
  /** What each entry says, depending on who is looking. */
  label(appointment: Appointment): string
}) {
  const [offset, setOffset] = useState(0)

  const days = useMemo(() => {
    const anchor = addWeeks(new Date(), offset)
    return eachDayOfInterval({
      start: startOfWeek(anchor, { weekStartsOn: 1 }),
      end: endOfWeek(anchor, { weekStartsOn: 1 }),
    })
  }, [offset])

  const onDay = (day: Date) => appointments.filter((a) => isSameDay(new Date(a.appointmentDatetime), day))
  const weekHasVisits = days.some((day) => onDay(day).length > 0)

  return (
    <section aria-label="Week view">
      <div className="mb-3 flex items-center gap-1">
        <IconButton label="Previous week" icon={ChevronLeft} onClick={() => setOffset((value) => value - 1)} />
        <IconButton label="Next week" icon={ChevronRight} onClick={() => setOffset((value) => value + 1)} />
        <p aria-live="polite" className="tnum ml-1 flex-1 text-sm font-medium">
          {format(days[0], 'd MMM')} to {format(days[6], 'd MMM yyyy')}
        </p>
        {offset !== 0 && <Button tone="quiet" onClick={() => setOffset(0)}>This week</Button>}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={offset}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.16 }}
          className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-7"
        >
          {days.map((day) => {
            const visits = onDay(day)
            return (
              <div
                key={day.getTime()}
                className={`p-3 md:min-h-56 ${isToday(day) ? 'bg-paper' : 'bg-mist'} ${visits.length ? '' : 'hidden md:block'}`}
              >
                <h2 className="mb-3 flex items-baseline gap-1.5 font-sans text-xs tracking-normal text-ink-soft">
                  {format(day, 'EEE')} <span className={`display tnum text-2xl ${isToday(day) ? 'text-lagoon' : 'text-ink'}`}>{format(day, 'd')}</span>
                </h2>
                <ul className="space-y-1.5">
                  {visits.map((visit) => (
                    <li key={visit.id} className="rounded-xl border border-line bg-field px-2.5 py-1.5 text-xs transition-colors hover:border-ink/40">
                      <span className="tnum flex items-center gap-1 font-medium">
                        <span aria-hidden className={`size-1.5 rounded-full ${DOT[visit.status]}`} />
                        <span className={visit.status === 'CANCELLED' ? 'line-through' : ''}>
                          {format(new Date(visit.appointmentDatetime), 'HH:mm')}
                        </span>
                        <span className="sr-only">{STATUS_LABEL(visit.status)}</span>
                      </span>
                      <span className="block truncate text-ink-soft">{label(visit)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </motion.div>
      </AnimatePresence>

      {!weekHasVisits && <p className="mt-3 text-sm text-ink-soft md:hidden">Nothing this week.</p>}
    </section>
  )
}
