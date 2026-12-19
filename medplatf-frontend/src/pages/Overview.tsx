import { format, isToday, isTomorrow, startOfDay } from 'date-fns'
import { CalendarPlus } from 'lucide-react'
import { motion } from 'motion/react'
import { lazy, Suspense, useMemo } from 'react'
import { Link } from 'react-router'
import { useSession, useRole } from '../auth/session'
import { StatusChip, TYPE_LABEL } from '../components/AppointmentBits'
import { FieldCanvas } from '../components/alive/FieldCanvas'
import { Reveal } from '../components/alive/Reveal'
import { CountUp, EmptyState, ErrorNotice, Skeleton } from '../components/ui'
import { errorMessage } from '../lib/api'
import { can } from '../lib/permissions'
import { useAppointments, useDoctors, useNames, usePatients } from '../lib/queries'
import type { Appointment } from '../lib/types'

const AdminInsights = lazy(() => import('../components/AdminInsights'))
const SCHEDULE_LENGTH = 8

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

function dayLabel(day: Date) {
  if (isToday(day)) return 'Today'
  if (isTomorrow(day)) return 'Tomorrow'
  return format(day, 'EEEE d MMMM')
}

export default function Overview() {
  const { name } = useSession()
  const role = useRole()
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const names = useNames()

  const upcoming = useMemo(() => {
    const now = Date.now()
    return (appointments.data ?? []).filter(
      (a) => a.status === 'SCHEDULED' && new Date(a.appointmentDatetime).getTime() >= now,
    )
  }, [appointments.data])

  const days = useMemo(() => {
    const groups = new Map<number, Appointment[]>()
    for (const appointment of upcoming.slice(0, SCHEDULE_LENGTH)) {
      const key = startOfDay(new Date(appointment.appointmentDatetime)).getTime()
      groups.set(key, [...(groups.get(key) ?? []), appointment])
    }
    return [...groups.entries()]
  }, [upcoming])

  const all = appointments.data ?? []
  const stats = [
    { label: 'Today', value: upcoming.filter((a) => isToday(new Date(a.appointmentDatetime))).length },
    { label: 'Upcoming', value: upcoming.length },
    ...(role === 'PATIENT'
      ? [{ label: 'Completed', value: all.filter((a) => a.status === 'COMPLETED').length }]
      : [{ label: 'Patients', value: patients.data?.length ?? 0 }]),
    ...(role === 'ADMIN' ? [{ label: 'Doctors', value: doctors.data?.length ?? 0 }] : []),
  ]

  const next = upcoming[0]
  const canBook = can(role, 'appointments.book')

  return (
    <>
      <header className="relative -mx-5 -mt-8 mb-8 overflow-hidden px-5 pt-10 pb-24 md:-mx-12 md:-mt-12 md:px-12 md:pt-16 md:pb-28">
        <FieldCanvas className="absolute inset-0 size-full opacity-90" />
        <div className="relative grid gap-10 md:grid-cols-12 md:items-end">
          <motion.div
            className="md:col-span-7"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <p className="text-sm text-ink-soft">{format(new Date(), 'EEEE d MMMM')}</p>
            <h1 className="mt-4 text-5xl leading-[0.98] md:text-7xl">
              {greeting(new Date().getHours())}, {name}
            </h1>
            {upcoming.length === 0 && (
              <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink-soft">Nothing is scheduled right now.</p>
            )}
            {canBook && (
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/appointments" data-magnetic="" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-coral px-6 text-sm font-medium text-ink transition-colors hover:bg-ink hover:text-mist">
                  <CalendarPlus aria-hidden className="size-4" /> Book a visit
                </Link>
              </div>
            )}
          </motion.div>

          {next && (
            <motion.div
              className="md:col-span-5"
              initial={{ opacity: 0, y: 30, rotate: 1.5 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 1, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Link
                to="/appointments"
                data-tilt="6"
                className="spot relative block rounded-[28px] bg-ink p-7 text-mist dark:bg-paper dark:text-ink dark:ring-1 dark:ring-line"
              >
                <span className="flex items-center justify-between text-sm text-mist/70 dark:text-ink-soft">
                  Next up
                  <span className="flex items-center gap-2">
                    <span className="relative flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-pulse opacity-60 motion-reduce:hidden" />
                      <span className="relative inline-flex size-2 rounded-full bg-pulse" />
                    </span>
                    {dayLabel(startOfDay(new Date(next.appointmentDatetime)))}
                  </span>
                </span>
                <time dateTime={next.appointmentDatetime} className="display tnum mt-6 block text-7xl leading-none md:text-8xl">
                  {format(new Date(next.appointmentDatetime), 'HH:mm')}
                </time>
                <span className="mt-6 block border-t border-mist/15 pt-4 text-[15px] dark:border-line">
                  {role !== 'DOCTOR' && <>With {names.doctor(next.doctorId)}</>}
                  {role !== 'PATIENT' && <span className={role === 'ADMIN' ? 'block text-mist/70 dark:text-ink-soft' : ''}>{names.patient(next.patientId)}</span>}
                </span>
                <span className="mt-1 block text-sm text-mist/60 dark:text-ink-soft">{TYPE_LABEL[next.appointmentType]}</span>
              </Link>
            </motion.div>
          )}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-y-8 border-y border-line py-8 md:grid-flow-col md:auto-cols-fr md:grid-cols-none">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: index * 0.08, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
            className={`px-1 md:px-8 ${index > 0 ? 'md:border-l md:border-line' : 'md:pl-0'}`}
          >
            <dt className="text-sm text-ink-soft">{stat.label}</dt>
            <dd className="display mt-2 text-5xl leading-none md:text-6xl"><CountUp value={stat.value} /></dd>
          </motion.div>
        ))}
      </dl>

      {role === 'ADMIN' && (
        <Suspense fallback={null}>
          <AdminInsights />
        </Suspense>
      )}

      <Reveal as="section" className="mt-20 grid gap-8 md:grid-cols-12">
        <div className="md:col-span-4">
          <h2 id="schedule" className="text-3xl md:text-4xl">Schedule</h2>
        </div>
        <div aria-labelledby="schedule" className="md:col-span-8">

        {appointments.isPending && <Skeleton rows={3} />}
        {appointments.isError && <ErrorNotice message={errorMessage(appointments.error)} onRetry={() => appointments.refetch()} />}
        {appointments.isSuccess && days.length === 0 && (
          <EmptyState
            icon={CalendarPlus}
            title="No upcoming appointments"
            hint={can(role, 'appointments.book') ? 'Book one and it will appear here.' : 'New bookings will appear here.'}
            action={can(role, 'appointments.book') && (
              <Link to="/appointments" data-magnetic="" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-mist hover:bg-lagoon-deep">
                Go to appointments
              </Link>
            )}
          />
        )}

        <div className="space-y-10">
          {days.map(([day, items]) => (
            <div key={day}>
              <h3 className="mb-1 text-sm font-medium text-lagoon-deep">{dayLabel(new Date(day))}</h3>
              <ol className="divide-y divide-line border-t border-line">
                {items.map((appointment, index) => (
                  <motion.li
                    key={appointment.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.2 }}
                    className="group flex flex-wrap items-center gap-x-6 gap-y-1 py-4 transition-[padding] duration-300 hover:pl-2"
                  >
                    <time dateTime={appointment.appointmentDatetime} className="display tnum w-16 text-2xl">
                      {format(new Date(appointment.appointmentDatetime), 'HH:mm')}
                    </time>
                    <span className="min-w-0 flex-1 text-sm">
                      {role !== 'DOCTOR' && <>With {names.doctor(appointment.doctorId)}</>}
                      {role === 'ADMIN' && ' · '}
                      {role !== 'PATIENT' && names.patient(appointment.patientId)}
                    </span>
                    <StatusChip status={appointment.status} />
                  </motion.li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        </div>
      </Reveal>
    </>
  )
}
