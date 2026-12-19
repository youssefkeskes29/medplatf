import { differenceInYears, format } from 'date-fns'
import { UsersRound } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { useRole } from '../auth/session'
import { ResourceList } from '../components/ResourceList'
import { ConfirmDialog, Dialog, Field, FormActions } from '../components/ui'
import { getApi } from '../lib/api'
import { can } from '../lib/permissions'
import { useAccounts, useAction, useDoctors, usePatients } from '../lib/queries'
import type { Patient, PatientInput } from '../lib/types'

type Editing = Patient | 'new' | null

export default function Patients() {
  const role = useRole()
  const patients = usePatients()
  const manage = can(role, 'patients.manage')
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Patient | null>(null)

  const remove = useAction((id: number) => getApi().patients.remove(id), {
    success: 'Patient deleted.',
    invalidate: ['patients'],
    onDone: () => setDeleting(null),
  })

  const searchText = useCallback((p: Patient) => `${p.fullName} ${p.username} ${p.bloodType ?? ''} ${p.medicalHistory ?? ''}`, [])

  return (
    <>
      <ResourceList<Patient>
        title="Patients"
        noun="patient"
        icon={UsersRound}
        query={patients}
        searchText={searchText}
        rowName={(p) => p.fullName}
        href={(p) => `/patients/${p.id}`}
        renderDetail={(p) => [
          p.dateOfBirth && `${differenceInYears(new Date(), new Date(p.dateOfBirth))} years`,
          p.bloodType,
          p.medicalHistory,
        ].filter(Boolean).join(' · ') || 'No details yet'}
        onCreate={manage ? () => setEditing('new') : undefined}
        onEdit={manage ? setEditing : undefined}
        onDelete={manage ? setDeleting : undefined}
      />
      {editing && <PatientDialog key={editing === 'new' ? 'new' : editing.id} editing={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title={`Delete ${deleting?.fullName ?? 'this patient'}?`}
        description="This removes the medical record but keeps the login account."
        confirm="Delete"
        busy={remove.isPending}
      />
    </>
  )
}

function PatientDialog({ editing, onClose }: { editing: Exclude<Editing, null>; onClose(): void }) {
  const isNew = editing === 'new'
  const accounts = useAccounts()
  const patients = usePatients()
  const doctors = useDoctors()

  const [userId, setUserId] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState(isNew ? '' : editing.dateOfBirth ?? '')
  const [bloodType, setBloodType] = useState(isNew ? '' : editing.bloodType ?? '')
  const [medicalHistory, setMedicalHistory] = useState(isNew ? '' : editing.medicalHistory ?? '')

  const save = useAction(
    (input: PatientInput) => (isNew ? getApi().patients.create(input) : getApi().patients.update(editing.id, input)),
    { success: isNew ? 'Patient added.' : 'Patient updated.', invalidate: ['patients'], onDone: onClose },
  )

  const taken = new Set([...(patients.data ?? []), ...(doctors.data ?? [])].map((row) => row.id))
  const free = (accounts.data ?? []).filter((account) => !taken.has(account.id))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({
      userId: isNew ? Number(userId) : editing.id,
      dateOfBirth,
      bloodType: bloodType.trim() || undefined,
      medicalHistory: medicalHistory.trim() || undefined,
    })
  }

  return (
    <Dialog open onClose={onClose} title={isNew ? 'Add a patient' : `Edit ${editing.fullName}`}>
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
        <Field label="Date of birth">
          {(props) => <input {...props} type="date" required max={format(new Date(), 'yyyy-MM-dd')} value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} />}
        </Field>
        <Field label="Blood type">
          {(props) => <input {...props} maxLength={5} value={bloodType} onChange={(event) => setBloodType(event.target.value)} />}
        </Field>
        <Field label="Medical history">
          {(props) => <textarea {...props} rows={3} maxLength={1000} value={medicalHistory} onChange={(event) => setMedicalHistory(event.target.value)} />}
        </Field>
        <FormActions onCancel={onClose} submit="Save" busy={save.isPending} />
      </form>
    </Dialog>
  )
}
