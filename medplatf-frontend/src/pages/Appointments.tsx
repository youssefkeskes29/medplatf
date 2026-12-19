import { format } from 'date-fns'
import { Ban, CalendarClock, CalendarDays, CalendarPlus, CalendarX2, List, NotebookPen, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type FormEvent } from 'react'
import { useRole } from '../auth/session'
import { STATUS_LABEL, StatusChip, TYPE_LABEL } from '../components/AppointmentBits'
import { SlotPicker } from '../components/SlotPicker'
import { WeekCalendar } from '../components/WeekCalendar'
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorNotice, Field, FormActions, IconButton, PageHeader, Skeleton, TextAction } from '../components/ui'
import { errorMessage, getApi } from '../lib/api'
import { can } from '../lib/permissions'
import { useAction, useAppointments, useDoctors, useMyPatient, useNames, usePatients } from '../lib/queries'
import type { Appointment, AppointmentStatus, AppointmentType } from '../lib/types'

const FILTERS: { value: AppointmentStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]
const STATUSES: AppointmentStatus[] = ['SCHEDULED', 'COMPLETED', 'CANCELLED']

export default function Appointments() {
  const role = useRole()
  const appointments = useAppointments()
  const names = useNames()
  const [filter, setFilter] = useState<AppointmentStatus | 'ALL'>('ALL')
  const [booking, setBooking] = useState(false)
  const [view, setView] = useState<'list' | 'week'>('list')
  const [deleting, setDeleting] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [annotating, setAnnotating] = useState<Appointment | null>(null)

  const all = appointments.data ?? []
  const shown = useMemo(
    () => (filter === 'ALL' ? all : all.filter((a) => a.status === filter)),
    [all, filter],
  )

  const changeStatus = useAction(
    ({ id, status }: { id: number; status: AppointmentStatus }) => getApi().appointments.setStatus(id, status),
    { success: 'Status updated.', invalidate: ['appointments'] },
  )
  const cancel = useAction((id: number) => getApi().appointments.setStatus(id, 'CANCELLED'), {
    success: 'Appointment cancelled.',
    invalidate: ['appointments'],
    onDone: () => setCancelling(null),
  })
  const remove = useAction((id: number) => getApi().appointments.remove(id), {
    success: 'Appointment deleted.',
    invalidate: ['appointments'],
    onDone: () => setDeleting(null),
  })

  const bookButton = can(role, 'appointments.book') && (
    <Button tone="cta" onClick={() => setBooking(true)}><CalendarPlus aria-hidden className="size-4" /> Book appointment</Button>
  )

  return (
    <>
      <PageHeader
        title="Appointments"
        action={bookButton}
      />

      <div role="group" aria-label="Filter by status" className="mb-3 flex max-w-full gap-1 overflow-x-auto rounded-full border border-line p-1 align-top [scrollbar-width:none] sm:mb-8 sm:inline-flex">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`relative min-h-9 shrink-0 rounded-full px-4 text-sm whitespace-nowrap transition-colors ${filter === value ? 'text-mist dark:text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {filter === value && (
              <motion.span layoutId="status-filter" transition={{ type: 'spring', stiffness: 460, damping: 36 }} className="absolute inset-0 rounded-full bg-ink dark:bg-lagoon-deep" />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>

      <div role="group" aria-label="View" className="mb-8 ml-0 inline-flex gap-1 rounded-full border border-line p-1 align-top sm:ml-3">
        {([['list', 'List', List], ['week', 'Week', CalendarDays]] as const).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value)}
            className={`relative inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm transition-colors ${view === value ? 'text-mist dark:text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {view === value && (
              <motion.span layoutId="view-toggle" transition={{ type: 'spring', stiffness: 460, damping: 36 }} className="absolute inset-0 rounded-full bg-ink dark:bg-lagoon-deep" />
            )}
            <Icon aria-hidden className="relative size-4" />
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>

      {appointments.isPending && <Skeleton />}
      {appointments.isError && <ErrorNotice message={errorMessage(appointments.error)} onRetry={() => appointments.refetch()} />}
      {view === 'week' && appointments.isSuccess && (
        <WeekCalendar
          appointments={shown}
          label={(a) => (role === 'DOCTOR' ? names.patient(a.patientId) : names.doctor(a.doctorId))}
        />
      )}

      {view === 'list' && appointments.isSuccess && shown.length === 0 && (
        <EmptyState
          icon={CalendarX2}
          title={filter === 'ALL' ? 'No appointments yet' : `No ${STATUS_LABEL(filter).toLowerCase()} appointments`}
          hint={filter === 'ALL' ? 'Booked appointments will appear here.' : 'Try a different filter.'}
          action={filter === 'ALL' ? bookButton : <Button tone="quiet" onClick={() => setFilter('ALL')}>Show all</Button>}
        />
      )}

      {view === 'list' && <ul className="divide-y divide-line border-y border-line empty:border-0">
        <AnimatePresence initial={false}>
          {shown.map((appointment, index) => (
            <motion.li
              key={appointment.id}
              layout="position"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index * 0.03, 0.3) } }}
              exit={{ opacity: 0, x: -12, transition: { duration: 0.15 } }}
              className="flex flex-wrap items-center gap-x-8 gap-y-3 py-5 transition-colors duration-300 hover:bg-paper/70 md:px-3"
            >
              <time dateTime={appointment.appointmentDatetime} className="w-28 shrink-0">
                <span className="display tnum block text-3xl leading-none">{format(new Date(appointment.appointmentDatetime), 'HH:mm')}</span>
                <span className="tnum mt-1.5 block text-xs text-ink-soft">{format(new Date(appointment.appointmentDatetime), 'd MMM yyyy')}</span>
              </time>
              <div className="min-w-40 flex-1 text-sm">
                <p>{role === 'DOCTOR' ? names.patient(appointment.patientId) : names.doctor(appointment.doctorId)}</p>
                {role === 'ADMIN' && <p className="text-ink-soft">{names.patient(appointment.patientId)}</p>}
                <p className="text-xs text-ink-soft">{TYPE_LABEL[appointment.appointmentType]}</p>
                {appointment.notes && <p className="text-ink-soft">{appointment.notes}</p>}
                {appointment.doctorNotes && (
                  <p className="mt-2 border-l-2 border-lagoon py-0.5 pl-3 text-ink">
                    <span className="font-medium">Doctor's notes: </span>{appointment.doctorNotes}
                  </p>
                )}
              </div>
              {can(role, 'appointments.status') ? (
                <label className="text-sm">
                  <span className="sr-only">Status of the appointment at {format(new Date(appointment.appointmentDatetime), 'HH:mm, d MMM')}</span>
                  <select
                    value={appointment.status}
                    disabled={changeStatus.isPending}
                    onChange={(event) => changeStatus.mutate({ id: appointment.id, status: event.target.value as AppointmentStatus })}
                    className="min-h-10 rounded-full border border-line bg-field px-3"
                  >
                    {STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABEL(status)}</option>)}
                  </select>
                </label>
              ) : (
                <StatusChip status={appointment.status} />
              )}
              <div className="flex flex-wrap items-center md:w-72 md:justify-end">
              {can(role, 'appointments.notes') && (
                <TextAction label="Consultation notes" text="Notes" icon={NotebookPen} onClick={() => setAnnotating(appointment)} />
              )}
              {appointment.status === 'SCHEDULED' && can(role, 'appointments.reschedule') && (
                <TextAction label="Reschedule appointment" text="Reschedule" icon={CalendarClock} onClick={() => setMoving(appointment)} />
              )}
              {appointment.status === 'SCHEDULED' && can(role, 'appointments.cancel') && (
                <TextAction label="Cancel appointment" text="Cancel" icon={Ban} onClick={() => setCancelling(appointment)} />
              )}
              {can(role, 'appointments.delete') && (
                <IconButton label="Delete appointment" icon={Trash2} onClick={() => setDeleting(appointment)} />
              )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>}

      <BookDialog open={booking} onClose={() => setBooking(false)} />
      {moving && <RescheduleDialog key={moving.id} appointment={moving} onClose={() => setMoving(null)} />}
      {annotating && <NotesDialog key={annotating.id} appointment={annotating} onClose={() => setAnnotating(null)} />}
      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
        title="Cancel this appointment?"
        description="The time becomes free for other patients. The appointment stays in your history."
        confirm="Cancel appointment"
        busy={cancel.isPending}
      />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Delete this appointment?"
        description="This removes it for the doctor and the patient, and cannot be undone."
        confirm="Delete"
        busy={remove.isPending}
      />
    </>
  )
}

function BookDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const role = useRole()
  const doctors = useDoctors()
  const patients = usePatients()
  const me = useMyPatient()

  const [doctorId, setDoctorId] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [kind, setKind] = useState<AppointmentType>('CONSULTATION')
  const [patientId, setPatientId] = useState('')
  const [when, setWhen] = useState('')
  const [notes, setNotes] = useState('')
  const [whenError, setWhenError] = useState<string>()

  const close = () => {
    setDoctorId(''); setSpecialty(''); setKind('CONSULTATION'); setPatientId(''); setWhen(''); setNotes(''); setWhenError(undefined)
    onClose()
  }
  const chosenDoctor = doctorId ? Number(doctorId) : undefined

  const book = useAction(
    (input: Parameters<ReturnType<typeof getApi>['appointments']['create']>[0]) => getApi().appointments.create(input),
    { success: 'Appointment booked.', invalidate: ['appointments'], onDone: close },
  )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!when) {
      setWhenError('Choose a time.')
      return
    }
    setWhenError(undefined)
    const patient = role === 'PATIENT' ? me.data?.id : Number(patientId)
    if (!patient) return
    book.mutate({
      doctor_id: Number(doctorId),
      patient_id: patient,
      appointment_datetime: when,
      appointment_type: kind,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    })
  }

  return (
    <Dialog open={open} onClose={close} title="Book an appointment">
      {role === 'PATIENT' && me.isError && <ErrorNotice message={errorMessage(me.error)} />}
      <form onSubmit={submit}>
        <Field label="Specialty">
          {(props) => (
            <select {...props} value={specialty} onChange={(event) => { setSpecialty(event.target.value); setDoctorId(''); setWhen('') }}>
              <option value="">All specialties</option>
              {[...new Set(doctors.data?.map((doctor) => doctor.specialization).filter((name) => name !== null))].sort().map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Doctor">
          {(props) => (
            <select {...props} required value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
              <option value="" disabled>Choose a doctor</option>
              {doctors.data?.filter((doctor) => !specialty || doctor.specialization === specialty).map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  Dr {doctor.fullName}{doctor.specialization ? `, ${doctor.specialization}` : ''}
                </option>
              ))}
            </select>
          )}
        </Field>
        {role !== 'PATIENT' && (
          <Field label="Patient">
            {(props) => (
              <select {...props} required value={patientId} onChange={(event) => setPatientId(event.target.value)}>
                <option value="" disabled>Choose a patient</option>
                {patients.data?.map((patient) => <option key={patient.id} value={patient.id}>{patient.fullName}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field label="Reason for visit">
          {(props) => (
            <select {...props} value={kind} onChange={(event) => setKind(event.target.value as AppointmentType)}>
              {Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </Field>
        <SlotPicker doctorId={chosenDoctor} value={when} onChange={(iso) => { setWhen(iso); setWhenError(undefined) }} error={whenError} />
        <Field label="Notes" hint="Optional. Visible to the doctor and the patient.">
          {(props) => <textarea {...props} rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
        <FormActions onCancel={close} submit="Book" busy={book.isPending} />
      </form>
    </Dialog>
  )
}

function RescheduleDialog({ appointment, onClose }: { appointment: Appointment; onClose(): void }) {
  const [when, setWhen] = useState('')
  const [whenError, setWhenError] = useState<string>()
  const move = useAction((iso: string) => getApi().appointments.reschedule(appointment.id, iso), {
    success: 'Appointment moved.',
    invalidate: ['appointments'],
    onDone: onClose,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!when) {
      setWhenError('Choose a time.')
      return
    }
    move.mutate(when)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Reschedule appointment"
      description={`Currently ${format(new Date(appointment.appointmentDatetime), "d MMM yyyy 'at' HH:mm")}.`}
    >
      <form onSubmit={submit}>
        <SlotPicker doctorId={appointment.doctorId} value={when} onChange={(iso) => { setWhen(iso); setWhenError(undefined) }} error={whenError} />
        <FormActions onCancel={onClose} submit="Move appointment" busy={move.isPending} />
      </form>
    </Dialog>
  )
}

function NotesDialog({ appointment, onClose }: { appointment: Appointment; onClose(): void }) {
  const [notes, setNotes] = useState(appointment.doctorNotes ?? '')
  const save = useAction((text: string) => getApi().appointments.saveDoctorNotes(appointment.id, text), {
    success: 'Notes saved.',
    invalidate: ['appointments'],
    onDone: onClose,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(notes)
  }

  return (
    <Dialog open onClose={onClose} title="Consultation notes" description="The patient can read these notes.">
      <form onSubmit={submit}>
        <Field label="Notes">
          {(props) => <textarea {...props} rows={5} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
        <FormActions onCancel={onClose} submit="Save notes" busy={save.isPending} />
      </form>
    </Dialog>
  )
}
