import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays } from 'date-fns'
import { useMemo } from 'react'
import { useRole } from '../auth/session'
import { useToast } from '../components/Toast'
import { errorMessage, getApi } from './api'
import { can } from './permissions'
import type { Doctor, Patient } from './types'

export function useAppointments() {
  return useQuery({ queryKey: ['appointments'], queryFn: () => getApi().appointments.list() })
}

export function useAccounts() {
  const role = useRole()
  return useQuery({
    queryKey: ['accounts'],
    queryFn: () => getApi().accounts.list(),
    enabled: can(role, 'accounts.manage'),
  })
}

export function usePatients() {
  const role = useRole()
  return useQuery({
    queryKey: ['patients'],
    queryFn: () => getApi().patients.list(),
    enabled: can(role, 'patients.list'),
  })
}

export function useDoctors() {
  const role = useRole()
  return useQuery({
    queryKey: ['doctors'],
    queryFn: () => getApi().doctors.list(),
    enabled: can(role, 'doctors.list'),
  })
}

/** The caller's own patient row. No screen ever asks a patient for their ID. */
export function useMyPatient() {
  const role = useRole()
  return useQuery({
    queryKey: ['patients', 'me'],
    queryFn: () => getApi().patients.me(),
    enabled: role === 'PATIENT',
  })
}

export function useMyDoctor() {
  const role = useRole()
  return useQuery({
    queryKey: ['doctors', 'me'],
    queryFn: () => getApi().doctors.me(),
    enabled: role === 'DOCTOR',
  })
}

export function useDoctorSchedule(doctorId: number | undefined) {
  return useQuery({
    queryKey: ['doctors', doctorId, 'schedule'],
    queryFn: () => getApi().doctors.schedule(doctorId as number),
    enabled: doctorId !== undefined,
  })
}

/** A doctor's taken times for one local day. */
export function useAvailability(doctorId: number | undefined, day: Date | undefined) {
  return useQuery({
    queryKey: ['appointments', 'availability', doctorId, day?.getTime()],
    queryFn: () => getApi().appointments.availability(
      doctorId as number,
      (day as Date).toISOString(),
      addDays(day as Date, 1).toISOString(),
    ),
    enabled: doctorId !== undefined && day !== undefined,
    staleTime: 0,
  })
}

/** Names for ids on an appointment, from whichever lists this role may read. */
export function useNames() {
  const patients = usePatients().data
  const doctors = useDoctors().data
  const myPatient = useMyPatient().data
  const myDoctor = useMyDoctor().data

  return useMemo(() => {
    const index = <T extends Patient | Doctor>(rows: (T | undefined)[]) =>
      new Map(rows.filter((row) => row !== undefined).map((row) => [row.id, row.fullName]))
    const patientNames = index([...(patients ?? []), myPatient])
    const doctorNames = index([...(doctors ?? []), myDoctor])
    return {
      patient: (id: number) => patientNames.get(id) ?? `Patient ${id}`,
      doctor: (id: number) => {
        const name = doctorNames.get(id)
        return name ? `Dr ${name}` : `Doctor ${id}`
      },
    }
  }, [patients, doctors, myPatient, myDoctor])
}

interface ActionOptions {
  success: string
  invalidate: string[]
  onDone?: () => void
}

/** A write that refreshes the affected lists and reports the outcome in a toast. */
export function useAction<Input, Output>(run: (input: Input) => Promise<Output>, options: ActionOptions) {
  const client = useQueryClient()
  const toast = useToast()

  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      await Promise.all(options.invalidate.map((key) => client.invalidateQueries({ queryKey: [key] })))
      toast.show(options.success)
      options.onDone?.()
    },
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })
}
