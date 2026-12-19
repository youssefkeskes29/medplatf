import { format, startOfWeek, subWeeks } from 'date-fns'
import { motion } from 'motion/react'
import { useMemo, type ReactNode } from 'react'
import { useAppointments, useNames } from '../lib/queries'
import { CountUp } from './ui'

const WEEKS = 8

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`border-t border-line pt-5 ${className}`}>
      <h3 className="mb-5 text-sm text-ink-soft">{title}</h3>
      {children}
    </div>
  )
}

/** Horizontal bars with the value written beside each, so colour never carries meaning alone. */
function BarList({ rows, caption }: { rows: { label: string; value: number }[]; caption: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  return (
    <>
      <ul className="space-y-3" aria-hidden>
        {rows.map((row, index) => (
          <li key={row.label}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate">{row.label}</span>
              <span className="tnum font-medium">{row.value}</span>
            </div>
            <div className="h-1.5 rounded-full bg-line/70">
              <motion.div
                className="h-1.5 rounded-full bg-lagoon"
                initial={{ width: 0 }}
                animate={{ width: `${(row.value / max) * 100}%` }}
                transition={{ delay: index * 0.08, duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>
          </li>
        ))}
      </ul>
      <DataTable caption={caption} rows={rows} />
    </>
  )
}

function DataTable({ caption, rows }: { caption: string; rows: { label: string; value: number }[] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}><th scope="row">{row.label}</th><td>{row.value}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

function WeeklyBars({ weeks }: { weeks: { label: string; value: number }[] }) {
  const max = Math.max(1, ...weeks.map((week) => week.value))
  return (
    <>
      <div aria-hidden className="flex h-56 items-stretch gap-3">
        {weeks.map((week, index) => (
          <div key={week.label} className="group flex min-w-0 flex-1 flex-col items-center">
            <div className="flex w-full flex-1 flex-col items-center justify-end">
              <span className="tnum mb-1 text-xs font-medium">{week.value}</span>
              <motion.div
                className="w-full max-w-10 rounded-t-md bg-ink/85 transition-colors duration-300 group-hover:bg-lagoon dark:bg-lagoon"
                initial={{ height: 0 }}
                animate={{ height: `${(week.value / max) * 78}%` }}
                transition={{ delay: index * 0.05, duration: 0.5, ease: 'easeOut' }}
              />
            </div>
            <span className="tnum mt-1 w-full truncate border-t border-line pt-1 text-center text-[11px] text-ink-soft">{week.label}</span>
          </div>
        ))}
      </div>
      <DataTable caption="Appointments per week" rows={weeks} />
    </>
  )
}

export default function AdminInsights() {
  const appointments = useAppointments().data
  const names = useNames()

  const insights = useMemo(() => {
    const all = appointments ?? []
    const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 })
    const weeks = Array.from({ length: WEEKS }, (_, index) => {
      const start = subWeeks(thisWeek, WEEKS - 1 - index)
      const end = subWeeks(thisWeek, WEEKS - 2 - index)
      return {
        label: format(start, 'd MMM'),
        value: all.filter((a) => {
          const when = new Date(a.appointmentDatetime)
          return when >= start && when < end
        }).length,
      }
    })

    const count = (status: string) => all.filter((a) => a.status === status).length
    const perDoctor = new Map<number, number>()
    for (const appointment of all) {
      if (appointment.status !== 'CANCELLED') {
        perDoctor.set(appointment.doctorId, (perDoctor.get(appointment.doctorId) ?? 0) + 1)
      }
    }

    return {
      weeks,
      total: all.length,
      cancelled: count('CANCELLED'),
      rate: all.length ? Math.round((count('CANCELLED') / all.length) * 100) : 0,
      status: [
        { label: 'Scheduled', value: count('SCHEDULED') },
        { label: 'Completed', value: count('COMPLETED') },
        { label: 'Cancelled', value: count('CANCELLED') },
      ],
      doctors: [...perDoctor.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
  }, [appointments])

  return (
    <section aria-labelledby="activity" className="mt-20">
      <h2 id="activity" className="mb-8 text-3xl md:text-4xl">Clinic activity</h2>
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-12">
        <Panel title="Appointments per week" className="md:col-span-8">
          <WeeklyBars weeks={insights.weeks} />
        </Panel>
        <Panel title="Cancellation rate" className="md:col-span-4">
          <p className="display text-8xl leading-none"><CountUp value={insights.rate} /><span className="ml-1 text-5xl text-ink-soft">%</span></p>
          <p className="mt-1 text-sm text-ink-soft">
            <span className="tnum">{insights.cancelled}</span> of <span className="tnum">{insights.total}</span> appointments
          </p>
        </Panel>
        <Panel title="By status" className="md:col-span-4">
          <BarList rows={insights.status} caption="Appointments by status" />
        </Panel>
        <Panel title="Busiest doctors" className="md:col-span-8">
          {insights.doctors.length ? (
            <BarList
              rows={insights.doctors.map(([id, value]) => ({ label: names.doctor(id), value }))}
              caption="Appointments per doctor"
            />
          ) : (
            <p className="text-sm text-ink-soft">This fills in once appointments are booked.</p>
          )}
        </Panel>
      </div>
    </section>
  )
}
