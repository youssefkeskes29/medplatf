import { Stethoscope } from 'lucide-react'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useRole } from '../auth/session'
import { ResourceList } from '../components/ResourceList'
import { ConfirmDialog, Dialog, Field, FormActions } from '../components/ui'
import { getApi } from '../lib/api'
import { can } from '../lib/permissions'
import { useAccounts, useAction, useDoctors, usePatients } from '../lib/queries'
import type { Doctor, DoctorInput } from '../lib/types'

type Editing = Doctor | 'new' | null

export default function Doctors() {
  const role = useRole()
  const doctors = useDoctors()
  const manage = can(role, 'doctors.manage')
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Doctor | null>(null)

  const remove = useAction((id: number) => getApi().doctors.remove(id), {
    success: 'Doctor deleted.',
    invalidate: ['doctors'],
    onDone: () => setDeleting(null),
  })

  const [specialty, setSpecialty] = useState('All')
  const specialties = useMemo(
    () => [...new Set((doctors.data ?? []).map((d) => d.specialization).filter((s) => s !== null))].sort(),
    [doctors.data],
  )
  const filter = useCallback((d: Doctor) => specialty === 'All' || d.specialization === specialty, [specialty])

  const searchText = useCallback((d: Doctor) => `${d.fullName} ${d.username} ${d.specialization ?? ''} ${d.licenseNumber}`, [])

  return (
    <>
      <ResourceList<Doctor>
        title="Doctors"
        intro={manage ? undefined : 'The doctors you can book with.'}
        noun="doctor"
        icon={Stethoscope}
        query={doctors}
        searchText={searchText}
        rowName={(d) => `Dr ${d.fullName}`}
        filter={filter}
        toolbar={specialties.length > 1 && (
          <div role="group" aria-label="Filter by specialty" className="mb-8 flex flex-wrap gap-2">
            {['All', ...specialties].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={specialty === name}
                onClick={() => setSpecialty(name)}
                className={`min-h-9 rounded-full px-4 text-sm transition ${specialty === name ? 'bg-ink text-mist dark:bg-lagoon' : 'text-ink-soft ring-1 ring-line hover:text-ink hover:ring-ink'}`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        renderDetail={(d) => [
          d.specialization,
          d.yearsOfExperience !== null && `${d.yearsOfExperience} years`,
        ].filter(Boolean).join(' · ') || d.licenseNumber}
        onCreate={manage ? () => setEditing('new') : undefined}
        onEdit={manage ? setEditing : undefined}
        onDelete={manage ? setDeleting : undefined}
      />
      {editing && <DoctorDialog key={editing === 'new' ? 'new' : editing.id} editing={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title={`Delete Dr ${deleting?.fullName ?? 'this doctor'}?`}
        description="This removes the doctor profile but keeps the login account."
        confirm="Delete"
        busy={remove.isPending}
      />
    </>
  )
}

function DoctorDialog({ editing, onClose }: { editing: Exclude<Editing, null>; onClose(): void }) {
  const isNew = editing === 'new'
  const accounts = useAccounts()
  const patients = usePatients()
  const doctors = useDoctors()

  const [userId, setUserId] = useState('')
  const [licenseNumber, setLicenseNumber] = useState(isNew ? '' : editing.licenseNumber)
  const [specialization, setSpecialization] = useState(isNew ? '' : editing.specialization ?? '')
  const [years, setYears] = useState(isNew ? '' : String(editing.yearsOfExperience ?? ''))

  const save = useAction(
    (input: DoctorInput) => (isNew ? getApi().doctors.create(input) : getApi().doctors.update(editing.id, input)),
    { success: isNew ? 'Doctor added.' : 'Doctor updated.', invalidate: ['doctors'], onDone: onClose },
  )

  const taken = new Set([...(patients.data ?? []), ...(doctors.data ?? [])].map((row) => row.id))
  const free = (accounts.data ?? []).filter((account) => !taken.has(account.id))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({
      userId: isNew ? Number(userId) : editing.id,
      licenseNumber: licenseNumber.trim(),
      specialization: specialization.trim(),
      yearsOfExperience: Number(years),
    })
  }

  return (
    <Dialog open onClose={onClose} title={isNew ? 'Add a doctor' : `Edit Dr ${editing.fullName}`}>
      <form onSubmit={submit}>
        {isNew && (
          <Field label="Account" hint={free.length ? undefined : 'Every account already has a profile. Create an account first.'}>
            {(props) => (
              <select {...props} required value={userId} onChange={(event) => setUserId(event.target.value)}>
                <option value="" disabled>Choose an account</option>
                {free.map((account) => <option key={account.id} value={account.id}>{account.fullName}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field label="Licence number">
          {(props) => <input {...props} required maxLength={50} value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} />}
        </Field>
        <Field label="Specialisation">
          {(props) => <input {...props} required maxLength={100} value={specialization} onChange={(event) => setSpecialization(event.target.value)} />}
        </Field>
        <Field label="Years of experience">
          {(props) => <input {...props} type="number" required min={0} value={years} onChange={(event) => setYears(event.target.value)} />}
        </Field>
        <FormActions onCancel={onClose} submit="Save" busy={save.isPending} />
      </form>
    </Dialog>
  )
}
