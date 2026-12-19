import { addDays, addHours, setHours, setMinutes, startOfHour } from 'date-fns'
import { ApiFailure } from './api'
import { can, type Permission } from './permissions'
import type { Account, Api, Appointment, Doctor, MedicalEntry, Patient, Role, WorkingDay } from './types'

const OWN_DOCTOR = 2
const OWN_PATIENT = 3

/** In-memory backend for VITE_DEMO=true. It applies the same rules as the real services. */
export function createMockApi(getRole: () => Role): Api {
  const at = (days: number, hour: number) =>
    setMinutes(setHours(addDays(new Date(), days), hour), 0).toISOString()
  const stamp = new Date().toISOString()

  const accounts: Account[] = ([
    ['admin1', 1, 'Amira', 'Mansour'], ['doctor1', 2, 'Leila', 'Ben Salah'], ['patient1', 3, 'Ahmed', 'Ben Ali'],
    ['doctor2', 4, 'Nadia', 'Haddad'], ['patient2', 5, 'Sami', 'Khelifi'], ['newhire', 6, 'Hana', 'Riahi'],
  ] as const).map(([username, id, firstName, lastName]) => ({
    id,
    username,
    email: `${username}@medplatf.test`,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const week: WorkingDay[] = [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime: '08:00:00', endTime: '18:00:00' }))
  const schedules = new Map<number, WorkingDay[]>([[2, week], [4, week]])
  let entries: (MedicalEntry & { patientId: number })[] = [
    { id: 1, patientId: 3, type: 'ALLERGY', title: 'Pollen', details: 'Mild and seasonal.', author: 'Dr Leila Ben Salah', createdAt: stamp },
  ]

  const doctors: Doctor[] = [
    { id: 2, username: 'doctor1', fullName: 'Leila Ben Salah', licenseNumber: 'TN-DOC-0001', specialization: 'General medicine', yearsOfExperience: 12, keycloakId: 'd1' },
    { id: 4, username: 'doctor2', fullName: 'Nadia Haddad', licenseNumber: 'TN-DOC-0002', specialization: 'Cardiology', yearsOfExperience: 8, keycloakId: 'd2' },
  ]
  const patients: Patient[] = [
    { id: 3, username: 'patient1', fullName: 'Ahmed Ben Ali', dateOfBirth: '1990-04-12', bloodType: 'O+', medicalHistory: 'No known allergies.', keycloakId: 'p1' },
    { id: 5, username: 'patient2', fullName: 'Sami Khelifi', dateOfBirth: '1985-11-30', bloodType: 'A-', medicalHistory: 'Penicillin allergy.', keycloakId: 'p2' },
  ]

  let nextId = 100
  const appointment = (doctorId: number, patientId: number, when: string, status: Appointment['status'], notes: string | null): Appointment => ({
    id: nextId++, doctorId, patientId, appointmentDatetime: when, status, appointmentType: 'CONSULTATION', notes, doctorNotes: null, createdAt: stamp, updatedAt: stamp,
  })
  let appointments: Appointment[] = [
    appointment(2, 3, addHours(startOfHour(new Date()), 2).toISOString(), 'SCHEDULED', 'Blood pressure review'),
    appointment(2, 5, at(1, 9), 'SCHEDULED', null),
    appointment(4, 3, at(3, 11), 'SCHEDULED', 'Follow-up after ECG'),
    appointment(2, 3, at(-6, 15), 'COMPLETED', 'Annual check-up'),
    appointment(4, 5, at(-2, 10), 'CANCELLED', null),
  ]

  const respond = async <T>(value: T): Promise<T> => {
    await new Promise((resolve) => setTimeout(resolve, 120))
    return structuredClone(value)
  }
  const allow = (permission: Permission) => {
    if (!can(getRole(), permission)) throw new ApiFailure('Your role does not allow this. Ask an administrator if you need it.')
  }
  const mine = (a: Appointment) => {
    const role = getRole()
    return role === 'ADMIN' || (role === 'DOCTOR' ? a.doctorId === OWN_DOCTOR : a.patientId === OWN_PATIENT)
  }
  const owned = (id: number) => {
    const found = appointments.find((a) => a.id === id)
    if (!found) throw new ApiFailure('That appointment no longer exists.')
    if (!mine(found)) throw new ApiFailure('This is not your appointment.')
    return found
  }
  const profile = <T extends { id: number }>(list: T[], id: number) => {
    const found = list.find((item) => item.id === id)
    if (!found) throw new ApiFailure('No profile is linked to this login.')
    return found
  }
  const username = (userId: number) => accounts.find((a) => a.id === userId)?.username ?? `user${userId}`

  return {
    appointments: {
      list: async () =>
        respond(appointments.filter(mine).sort((a, b) => a.appointmentDatetime.localeCompare(b.appointmentDatetime))),
      create: async (input) => {
        allow('appointments.book')
        if (getRole() === 'PATIENT' && input.patient_id !== OWN_PATIENT) {
          throw new ApiFailure('You can only book appointments for yourself.')
        }
        if (new Date(input.appointment_datetime) <= new Date()) throw new ApiFailure('Must be in the future.')
        const taken = appointments.some(
          (a) => a.doctorId === input.doctor_id && a.status !== 'CANCELLED' && a.appointmentDatetime === input.appointment_datetime,
        )
        if (taken) throw new ApiFailure('This doctor already has an appointment at that time.')
        const created = appointment(input.doctor_id, input.patient_id, input.appointment_datetime, 'SCHEDULED', input.notes ?? null)
        appointments.push(created)
        return respond(created)
      },
      setStatus: async (id, status) => {
        if (!(getRole() === 'PATIENT' && status === 'CANCELLED')) allow('appointments.status')
        const found = owned(id)
        found.status = status
        return respond(found)
      },
      reschedule: async (id, when) => {
        const found = owned(id)
        if (found.status !== 'SCHEDULED') throw new ApiFailure('Only a scheduled appointment can be moved.')
        if (new Date(when) <= new Date()) throw new ApiFailure('Must be in the future.')
        const taken = appointments.some(
          (a) => a.id !== id && a.doctorId === found.doctorId && a.status !== 'CANCELLED' && a.appointmentDatetime === when,
        )
        if (taken) throw new ApiFailure('This doctor already has an appointment at that time.')
        found.appointmentDatetime = when
        return respond(found)
      },
      saveDoctorNotes: async (id, notes) => {
        allow('appointments.notes')
        const found = owned(id)
        found.doctorNotes = notes.trim() || null
        return respond(found)
      },
      availability: async (doctorId, from, to) =>
        respond(appointments
          .filter((a) => a.doctorId === doctorId && a.status !== 'CANCELLED'
            && a.appointmentDatetime >= from && a.appointmentDatetime < to)
          .map((a) => a.appointmentDatetime)),
      remove: async (id) => {
        allow('appointments.delete')
        owned(id)
        appointments = appointments.filter((a) => a.id !== id)
        return respond(undefined)
      },
    },
    patients: {
      list: async () => { allow('patients.list'); return respond(patients) },
      me: async () => respond(profile(patients, OWN_PATIENT)),
      get: async (id) => respond(profile(patients, id)),
      file: async (id) => respond(entries.filter((entry) => entry.patientId === id)),
      addEntry: async (id, input) => {
        allow('file.write')
        const created = { id: nextId++, patientId: id, type: input.type, title: input.title, details: input.details ?? null, author: 'Dr Leila Ben Salah', createdAt: stamp }
        entries.push(created)
        return respond(created)
      },
      removeEntry: async (_id, entryId) => {
        allow('file.write')
        entries = entries.filter((entry) => entry.id !== entryId)
        return respond(undefined)
      },
      create: async (input) => {
        allow('patients.manage')
        const created: Patient = {
          id: input.userId, username: username(input.userId), fullName: username(input.userId), dateOfBirth: input.dateOfBirth,
          bloodType: input.bloodType ?? null, medicalHistory: input.medicalHistory ?? null, keycloakId: null,
        }
        patients.push(created)
        return respond(created)
      },
      update: async (id, input) => {
        if (!(getRole() === 'PATIENT' && id === OWN_PATIENT)) allow('patients.manage')
        return respond(Object.assign(profile(patients, id), {
          dateOfBirth: input.dateOfBirth, bloodType: input.bloodType ?? null, medicalHistory: input.medicalHistory ?? null,
        }))
      },
      remove: async (id) => {
        allow('patients.manage')
        patients.splice(patients.indexOf(profile(patients, id)), 1)
        return respond(undefined)
      },
    },
    doctors: {
      list: async () => { allow('doctors.list'); return respond(doctors) },
      me: async () => respond(profile(doctors, OWN_DOCTOR)),
      schedule: async (id) => respond(schedules.get(id) ?? []),
      saveSchedule: async (id, days) => {
        schedules.set(id, days)
        return respond(days)
      },
      create: async (input) => {
        allow('doctors.manage')
        const created: Doctor = {
          id: input.userId, username: username(input.userId), fullName: username(input.userId), licenseNumber: input.licenseNumber,
          specialization: input.specialization, yearsOfExperience: input.yearsOfExperience, keycloakId: null,
        }
        doctors.push(created)
        return respond(created)
      },
      update: async (id, input) => {
        if (!(getRole() === 'DOCTOR' && id === OWN_DOCTOR)) allow('doctors.manage')
        return respond(Object.assign(profile(doctors, id), {
          licenseNumber: input.licenseNumber, specialization: input.specialization, yearsOfExperience: input.yearsOfExperience,
        }))
      },
      remove: async (id) => {
        allow('doctors.manage')
        doctors.splice(doctors.indexOf(profile(doctors, id)), 1)
        return respond(undefined)
      },
    },
    accounts: {
      list: async () => { allow('accounts.manage'); return respond(accounts) },
      create: async (input) => {
        allow('accounts.manage')
        const created: Account = {
          id: nextId++, ...input, firstName: input.firstName ?? null, lastName: input.lastName ?? null,
          fullName: [input.firstName, input.lastName].filter(Boolean).join(' ') || input.username,
          createdAt: stamp, updatedAt: stamp,
        }
        accounts.push(created)
        return respond(created)
      },
      update: async (id, input) => {
        allow('accounts.manage')
        return respond(Object.assign(profile(accounts, id), input))
      },
      remove: async (id) => {
        allow('accounts.manage')
        if (doctors.some((d) => d.id === id) || patients.some((p) => p.id === id)) {
          throw new ApiFailure('This change conflicts with existing records. Check for duplicates or linked profiles.')
        }
        accounts.splice(accounts.indexOf(profile(accounts, id)), 1)
        return respond(undefined)
      },
    },
  }
}
