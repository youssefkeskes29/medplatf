import { useQuery } from '@tanstack/react-query'
import { differenceInYears, format } from 'date-fns'
import { ArrowLeft, Droplet, FilePlus2, FileText, Pill, ShieldAlert, Stethoscope, Syringe, Trash2, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useRole } from '../auth/session'
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorNotice, Field, FormActions, IconButton, Skeleton } from '../components/ui'
import { errorMessage, getApi } from '../lib/api'
import { can } from '../lib/permissions'
import { useAction, useAppointments, useMyPatient, useNames } from '../lib/queries'
import type { EntryType, MedicalEntry, MedicalEntryInput, Patient } from '../lib/types'

const TYPES: { type: EntryType; label: string; icon: LucideIcon }[] = [
  { type: 'ALLERGY', label: 'Allergies', icon: ShieldAlert },
  { type: 'CONDITION', label: 'Conditions', icon: Stethoscope },
  { type: 'MEDICATION', label: 'Medications', icon: Pill },
  { type: 'VACCINATION', label: 'Vaccinations', icon: Syringe },
  { type: 'NOTE', label: 'Notes', icon: FileText },
]

/** For doctors and admins, reached from the patient list. */
export function PatientFilePage() {
  const id = Number(useParams().id)
  const patient = useQuery({ queryKey: ['patients', id], queryFn: () => getApi().patients.get(id) })

  return (
    <>
      <Link to="/patients" className="group mb-6 inline-flex min-h-10 items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft aria-hidden className="size-4 transition-transform duration-300 group-hover:-translate-x-1" /> All patients
      </Link>
      {patient.isPending && <Skeleton />}
      {patient.isError && <ErrorNotice message={errorMessage(patient.error)} onRetry={() => patient.refetch()} />}
      {patient.data && <File patient={patient.data} heading={patient.data.fullName} />}
    </>
  )
}

/** For a patient reading their own file. */
export function MyFilePage() {
  const me = useMyPatient()
  return (
    <>
      {me.isPending && <Skeleton />}
      {me.isError && <ErrorNotice message={errorMessage(me.error)} onRetry={() => me.refetch()} />}
      {me.data && <File patient={me.data} heading="My file" />}
    </>
  )
}

function File({ patient, heading }: { patient: Patient; heading: string }) {
  const role = useRole()
  const write = can(role, 'file.write')
  const entries = useQuery({
    queryKey: ['patients', patient.id, 'file'],
    queryFn: () => getApi().patients.file(patient.id),
  })
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<MedicalEntry | null>(null)

  const remove = useAction((entryId: number) => getApi().patients.removeEntry(patient.id, entryId), {
    success: 'Entry removed.',
    invalidate: ['patients'],
    onDone: () => setRemoving(null),
  })

  const facts = [
    patient.dateOfBirth && `${differenceInYears(new Date(), new Date(patient.dateOfBirth))} years old`,
    patient.dateOfBirth && `Born ${format(new Date(patient.dateOfBirth), 'd MMMM yyyy')}`,
  ].filter(Boolean)

  return (
    <>
      <header className="mb-10 flex flex-wrap items-center gap-5 border-b border-line pb-8">
        <span aria-hidden className="display grid size-20 place-items-center rounded-full bg-ink text-3xl text-mist uppercase">
          {patient.fullName.slice(0, 2)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-4xl leading-tight md:text-5xl">{heading}</h1>
          <p className="mt-1 text-[15px] text-ink-soft">{facts.join(' · ') || 'No date of birth recorded'}</p>
        </div>
        {patient.bloodType && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm font-medium text-ink">
            <Droplet aria-hidden className="size-4" /> {patient.bloodType}
          </span>
        )}
        {write && <Button onClick={() => setAdding(true)}><FilePlus2 aria-hidden className="size-4" /> Add entry</Button>}
      </header>

      {patient.medicalHistory && (
        <p className="mb-10 max-w-3xl border-l-2 border-lagoon pl-5 text-[17px] leading-relaxed">
          <span className="font-medium">Summary: </span>{patient.medicalHistory}
        </p>
      )}

      {entries.isPending && <Skeleton rows={3} />}
      {entries.isError && <ErrorNotice message={errorMessage(entries.error)} onRetry={() => entries.refetch()} />}
      {entries.isSuccess && entries.data.length === 0 && (
        <EmptyState
          icon={FileText}
          title="Nothing in this file yet"
          hint={write ? 'Add allergies, conditions or medications as you learn them.' : 'Your doctor will add entries here.'}
        />
      )}

      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        {TYPES.map(({ type, label, icon: Icon }) => {
          const rows = (entries.data ?? []).filter((entry) => entry.type === type)
          if (rows.length === 0) return null
          return (
            <section key={type} aria-label={label} className="border-t border-ink pt-4">
              <h2 className="mb-3 flex items-center gap-2 text-2xl">
                <Icon aria-hidden strokeWidth={1.6} className="size-5 text-lagoon" /> {label}
              </h2>
              <ul>
                <AnimatePresence initial={false}>
                  {rows.map((entry) => (
                    <motion.li
                      key={entry.id}
                      layout="position"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -10, transition: { duration: 0.14 } }}
                      className="flex items-start gap-2 border-t border-line py-2 first:border-t-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{entry.title}</p>
                        {entry.details && <p className="text-sm text-ink-soft">{entry.details}</p>}
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {entry.author}{entry.createdAt && `, ${format(new Date(entry.createdAt), 'd MMM yyyy')}`}
                        </p>
                      </div>
                      {write && <IconButton label={`Remove ${entry.title}`} icon={Trash2} onClick={() => setRemoving(entry)} />}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )
        })}
      </div>

      <Visits patientId={patient.id} />

      {adding && <EntryDialog patientId={patient.id} onClose={() => setAdding(false)} />}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
        title={`Remove ${removing?.title ?? 'this entry'}?`}
        description="It will disappear from this medical file."
        confirm="Remove"
        busy={remove.isPending}
      />
    </>
  )
}

function Visits({ patientId }: { patientId: number }) {
  const appointments = useAppointments().data
  const names = useNames()
  const visits = useMemo(
    () => (appointments ?? []).filter((a) => a.patientId === patientId && a.status === 'COMPLETED').reverse(),
    [appointments, patientId],
  )

  if (visits.length === 0) return null

  return (
    <section aria-labelledby="visits" className="mt-16">
      <h2 id="visits" className="mb-5 text-3xl">Past visits</h2>
      <ol className="divide-y divide-line border-y border-line">
        {visits.map((visit) => (
          <li key={visit.id} className="py-4">
            <p className="text-sm">
              <time className="tnum font-medium" dateTime={visit.appointmentDatetime}>
                {format(new Date(visit.appointmentDatetime), 'd MMM yyyy')}
              </time>{' '}
              with {names.doctor(visit.doctorId)}
            </p>
            {visit.doctorNotes && <p className="mt-1 text-sm text-ink-soft">{visit.doctorNotes}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function EntryDialog({ patientId, onClose }: { patientId: number; onClose(): void }) {
  const [type, setType] = useState<EntryType>('ALLERGY')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')

  const add = useAction((input: MedicalEntryInput) => getApi().patients.addEntry(patientId, input), {
    success: 'Entry added.',
    invalidate: ['patients'],
    onDone: onClose,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate({ type, title: title.trim(), details: details.trim() || undefined })
  }

  return (
    <Dialog open onClose={onClose} title="Add to the medical file" description="The patient can read this entry.">
      <form onSubmit={submit}>
        <Field label="Type">
          {(props) => (
            <select {...props} value={type} onChange={(event) => setType(event.target.value as EntryType)}>
              <option value="ALLERGY">Allergy</option>
              <option value="CONDITION">Condition</option>
              <option value="MEDICATION">Medication</option>
              <option value="VACCINATION">Vaccination</option>
              <option value="NOTE">Note</option>
            </select>
          )}
        </Field>
        <Field label="Title">
          {(props) => <input {...props} required maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <Field label="Details">
          {(props) => <textarea {...props} rows={3} maxLength={1000} value={details} onChange={(event) => setDetails(event.target.value)} />}
        </Field>
        <FormActions onCancel={onClose} submit="Add entry" busy={add.isPending} />
      </form>
    </Dialog>
  )
}
