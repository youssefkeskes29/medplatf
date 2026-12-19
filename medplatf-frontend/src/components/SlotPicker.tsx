import { addDays, addMinutes, format, getISODay, setHours, startOfDay } from 'date-fns'
import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { useAvailability, useDoctorSchedule } from '../lib/queries'
import type { WorkingDay } from '../lib/types'
import { Field, Skeleton } from './ui'

const FIRST_HOUR = 8
const SLOT_COUNT = 20 // every 30 minutes, 08:00 to 17:30
const SLOT_MINUTES = 30

function at(day: Date, time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return addMinutes(startOfDay(day), hours * 60 + minutes)
}

/** Start times for one day. A doctor with no hours set gets the clinic's default day. */
function slotsFor(day: Date, hours: WorkingDay[]) {
  if (hours.length === 0) {
    const first = setHours(startOfDay(day), FIRST_HOUR)
    return Array.from({ length: SLOT_COUNT }, (_, index) => addMinutes(first, index * SLOT_MINUTES))
  }
  const today = hours.find((entry) => entry.dayOfWeek === getISODay(day))
  if (!today) return []
  const slots = []
  for (let slot = at(day, today.startTime); slot < at(day, today.endTime); slot = addMinutes(slot, SLOT_MINUTES)) {
    slots.push(slot)
  }
  return slots
}

export function SlotPicker({ doctorId, value, onChange, error }: {
  doctorId: number | undefined
  /** The chosen start time as an ISO string, or empty. */
  value: string
  onChange(iso: string): void
  error?: string
}) {
  const [day, setDay] = useState(() => format(addDays(new Date(), 1), 'yyyy-MM-dd'))
  const date = useMemo(() => new Date(`${day}T00:00`), [day])
  const valid = !Number.isNaN(date.getTime())
  const availability = useAvailability(doctorId, valid ? date : undefined)
  const schedule = useDoctorSchedule(doctorId)

  const slots = useMemo(() => {
    if (!valid) return []
    const now = Date.now()
    const busy = new Set((availability.data ?? []).map((iso) => new Date(iso).getTime()))
    return slotsFor(date, schedule.data ?? []).map((start) => ({
      start,
      free: start.getTime() > now && !busy.has(start.getTime()),
    }))
  }, [date, valid, availability.data, schedule.data])

  const anyFree = slots.some((slot) => slot.free)

  return (
    <>
      <Field label="Date">
        {(props) => (
          <input
            {...props}
            type="date"
            required
            min={format(new Date(), 'yyyy-MM-dd')}
            value={day}
            onChange={(event) => {
              setDay(event.target.value)
              onChange('')
            }}
          />
        )}
      </Field>
      <fieldset className="mb-4">
        <legend className="text-[13px] font-medium text-ink-soft">Time</legend>
        {doctorId === undefined ? (
          <p className="mt-1 text-sm text-ink-soft">Choose a doctor to see free times.</p>
        ) : availability.isPending || schedule.isPending ? (
          <Skeleton rows={1} />
        ) : availability.isError || schedule.isError ? (
          <p className="mt-1 text-sm text-rose-deep">We could not load free times. Close this and try again.</p>
        ) : slots.length === 0 ? (
          <p className="mt-1 text-sm text-ink-soft">This doctor does not work on this day. Try another day.</p>
        ) : !anyFree ? (
          <p className="mt-1 text-sm text-ink-soft">No free times on this day. Try another day.</p>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
              {slots.map(({ start, free }, index) => {
                const iso = start.toISOString()
                const chosen = iso === value
                return (
                  <motion.button
                    key={iso}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.012 }}
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    disabled={!free}
                    aria-pressed={chosen}
                    onClick={() => onChange(iso)}
                    className={`tnum min-h-10 rounded-full text-sm transition-colors ${
                      chosen
                        ? 'bg-ink text-mist dark:bg-lagoon'
                        : free
                          ? 'bg-field text-ink ring-1 ring-inset ring-line hover:ring-ink'
                          : 'cursor-not-allowed text-ink-soft line-through opacity-60'
                    }`}
                  >
                    {format(start, 'HH:mm')}
                  </motion.button>
                )
              })}
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">Crossed-out times are taken or have passed.</p>
          </>
        )}
        {error && <p className="mt-1 text-xs text-rose-deep">{error}</p>}
      </fieldset>
    </>
  )
}
