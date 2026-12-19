import { format } from 'date-fns'
import { useState, type FormEvent } from 'react'
import { useRole } from '../auth/session'
import { Button, ErrorNotice, Field, PageHeader, Skeleton } from '../components/ui'
import { errorMessage, getApi } from '../lib/api'
import { useAction, useDoctorSchedule, useMyDoctor, useMyPatient } from '../lib/queries'
import type { Doctor, DoctorInput, Patient, PatientInput, WorkingDay } from '../lib/types'

export default function Profile() {
  const role = useRole()
  return role === 'DOCTOR' ? <DoctorProfile /> : <PatientProfile />
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="max-w-xl">{children}</div>
}

function PatientProfile() {
  const me = useMyPatient()
  return (
    <>
      <PageHeader title="My profile" intro="Your details as your doctors see them." />
      {me.isPending && <Skeleton rows={3} />}
      {me.isError && <ErrorNotice message={errorMessage(me.error)} onRetry={() => me.refetch()} />}
      {me.data && <PatientForm key={me.data.id} patient={me.data} />}
    </>
  )
}

function PatientForm({ patient }: { patient: Patient }) {
  const [dateOfBirth, setDateOfBirth] = useState(patient.dateOfBirth ?? '')
  const [bloodType, setBloodType] = useState(patient.bloodType ?? '')
  const [medicalHistory, setMedicalHistory] = useState(patient.medicalHistory ?? '')

  const save = useAction((input: PatientInput) => getApi().patients.update(patient.id, input), {
    success: 'Profile saved.',
    invalidate: ['patients'],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({
      userId: patient.id,
      dateOfBirth,
      bloodType: bloodType.trim() || undefined,
      medicalHistory: medicalHistory.trim() || undefined,
    })
  }

  return (
    <Card>
      <form onSubmit={submit}>
        <Field label="Date of birth">
          {(props) => <input {...props} type="date" required max={format(new Date(), 'yyyy-MM-dd')} value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} />}
        </Field>
        <Field label="Blood type">
          {(props) => <input {...props} maxLength={5} value={bloodType} onChange={(event) => setBloodType(event.target.value)} />}
        </Field>
        <Field label="Medical history" hint="Allergies, conditions and anything else your doctor should know.">
          {(props) => <textarea {...props} rows={4} maxLength={1000} value={medicalHistory} onChange={(event) => setMedicalHistory(event.target.value)} />}
        </Field>
        <Button type="submit" disabled={save.isPending}>Save changes</Button>
      </form>
    </Card>
  )
}

function DoctorProfile() {
  const me = useMyDoctor()
  return (
    <>
      <PageHeader title="My profile" intro="Your details as patients see them when they book." />
      {me.isPending && <Skeleton rows={3} />}
      {me.isError && <ErrorNotice message={errorMessage(me.error)} onRetry={() => me.refetch()} />}
      {me.data && <DoctorForm key={me.data.id} doctor={me.data} />}
      {me.data && <HoursSection doctorId={me.data.id} />}
    </>
  )
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function HoursSection({ doctorId }: { doctorId: number }) {
  const schedule = useDoctorSchedule(doctorId)
  return (
    <section aria-labelledby="hours" className="mt-14">
      <h2 id="hours" className="mb-5 text-3xl">Working hours</h2>
      {schedule.isPending && <Skeleton rows={2} />}
      {schedule.isError && <ErrorNotice message={errorMessage(schedule.error)} onRetry={() => schedule.refetch()} />}
      {schedule.data && <HoursForm doctorId={doctorId} initial={schedule.data} />}
    </section>
  )
}

function HoursForm({ doctorId, initial }: { doctorId: number; initial: WorkingDay[] }) {
  const [days, setDays] = useState(() =>
    DAY_NAMES.map((_, index) => {
      const day = initial.find((entry) => entry.dayOfWeek === index + 1)
      return { on: Boolean(day), start: day?.startTime.slice(0, 5) ?? '08:00', end: day?.endTime.slice(0, 5) ?? '18:00' }
    }))

  const save = useAction((week: WorkingDay[]) => getApi().doctors.saveSchedule(doctorId, week), {
    success: 'Working hours saved.',
    invalidate: ['doctors'],
  })

  const change = (index: number, patch: Partial<(typeof days)[number]>) =>
    setDays((list) => list.map((day, position) => (position === index ? { ...day, ...patch } : day)))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(days.flatMap((day, index) =>
      day.on ? [{ dayOfWeek: index + 1, startTime: day.start, endTime: day.end }] : []))
  }

  return (
    <Card>
      <form onSubmit={submit}>
        <p className="mb-3 text-sm text-ink-soft">Patients can only book inside these hours.</p>
        <ul className="mb-6 divide-y divide-line border-y border-line">
          {days.map((day, index) => (
            <li key={DAY_NAMES[index]} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
              <label className="flex w-32 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-lagoon" checked={day.on} onChange={(event) => change(index, { on: event.target.checked })} />
                {DAY_NAMES[index]}
              </label>
              {day.on ? (
                <span className="flex items-center gap-2 text-sm">
                  <input aria-label={`${DAY_NAMES[index]} start`} type="time" required value={day.start} onChange={(event) => change(index, { start: event.target.value })} className="tnum min-h-10 rounded-lg border border-line bg-field px-2" />
                  to
                  <input aria-label={`${DAY_NAMES[index]} end`} type="time" required value={day.end} onChange={(event) => change(index, { end: event.target.value })} className="tnum min-h-10 rounded-lg border border-line bg-field px-2" />
                </span>
              ) : (
                <span className="text-sm text-ink-soft">Not working</span>
              )}
            </li>
          ))}
        </ul>
        <Button type="submit" disabled={save.isPending}>Save hours</Button>
      </form>
    </Card>
  )
}

function DoctorForm({ doctor }: { doctor: Doctor }) {
  const [licenseNumber, setLicenseNumber] = useState(doctor.licenseNumber)
  const [specialization, setSpecialization] = useState(doctor.specialization ?? '')
  const [years, setYears] = useState(String(doctor.yearsOfExperience ?? ''))

  const save = useAction((input: DoctorInput) => getApi().doctors.update(doctor.id, input), {
    success: 'Profile saved.',
    invalidate: ['doctors'],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({
      userId: doctor.id,
      licenseNumber: licenseNumber.trim(),
      specialization: specialization.trim(),
      yearsOfExperience: Number(years),
    })
  }

  return (
    <Card>
      <form onSubmit={submit}>
        <Field label="Licence number">
          {(props) => <input {...props} required maxLength={50} value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} />}
        </Field>
        <Field label="Specialisation">
          {(props) => <input {...props} required maxLength={100} value={specialization} onChange={(event) => setSpecialization(event.target.value)} />}
        </Field>
        <Field label="Years of experience">
          {(props) => <input {...props} type="number" required min={0} value={years} onChange={(event) => setYears(event.target.value)} />}
        </Field>
        <Button type="submit" disabled={save.isPending}>Save changes</Button>
      </form>
    </Card>
  )
}
