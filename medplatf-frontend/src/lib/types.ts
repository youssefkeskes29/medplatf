export type Role = 'ADMIN' | 'DOCTOR' | 'PATIENT'
export type AppointmentStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'
export type AppointmentType = 'CONSULTATION' | 'FOLLOW_UP' | 'CHECK_UP' | 'VACCINATION'
export type EntryType = 'ALLERGY' | 'CONDITION' | 'MEDICATION' | 'VACCINATION' | 'NOTE'

export interface Appointment {
  id: number
  doctorId: number
  patientId: number
  appointmentDatetime: string
  status: AppointmentStatus
  appointmentType: AppointmentType
  notes: string | null
  doctorNotes: string | null
  createdAt: string
  updatedAt: string
}

export interface NewAppointment {
  doctor_id: number
  patient_id: number
  appointment_datetime: string
  appointment_type: AppointmentType
  notes?: string
}

export interface Patient {
  id: number
  username: string
  fullName: string
  dateOfBirth: string | null
  bloodType: string | null
  medicalHistory: string | null
  keycloakId: string | null
}

export interface PatientInput {
  userId: number
  dateOfBirth: string
  bloodType?: string
  medicalHistory?: string
}

export interface WorkingDay {
  /** 1 is Monday, 7 is Sunday. */
  dayOfWeek: number
  startTime: string
  endTime: string
}

export interface MedicalEntry {
  id: number
  type: EntryType
  title: string
  details: string | null
  author: string
  createdAt: string | null
}

export interface MedicalEntryInput {
  type: EntryType
  title: string
  details?: string
}

export interface Doctor {
  id: number
  username: string
  fullName: string
  workingHours?: WorkingDay[]
  licenseNumber: string
  specialization: string | null
  yearsOfExperience: number | null
  keycloakId: string | null
}

export interface DoctorInput {
  userId: number
  licenseNumber: string
  specialization: string
  yearsOfExperience: number
}

export interface Account {
  id: number
  username: string
  email: string
  firstName: string | null
  lastName: string | null
  fullName: string
  createdAt: string
  updatedAt: string
}

export interface AccountInput {
  username: string
  email: string
  firstName?: string
  lastName?: string
}

export interface Api {
  appointments: {
    list(): Promise<Appointment[]>
    create(input: NewAppointment): Promise<Appointment>
    setStatus(id: number, status: AppointmentStatus): Promise<Appointment>
    reschedule(id: number, when: string): Promise<Appointment>
    saveDoctorNotes(id: number, notes: string): Promise<Appointment>
    /** Taken start times for one doctor, as ISO strings. */
    availability(doctorId: number, from: string, to: string): Promise<string[]>
    remove(id: number): Promise<void>
  }
  patients: {
    list(): Promise<Patient[]>
    me(): Promise<Patient>
    get(id: number): Promise<Patient>
    file(id: number): Promise<MedicalEntry[]>
    addEntry(id: number, input: MedicalEntryInput): Promise<MedicalEntry>
    removeEntry(id: number, entryId: number): Promise<void>
    create(input: PatientInput): Promise<Patient>
    update(id: number, input: PatientInput): Promise<Patient>
    remove(id: number): Promise<void>
  }
  doctors: {
    list(): Promise<Doctor[]>
    me(): Promise<Doctor>
    schedule(id: number): Promise<WorkingDay[]>
    saveSchedule(id: number, days: WorkingDay[]): Promise<WorkingDay[]>
    create(input: DoctorInput): Promise<Doctor>
    update(id: number, input: DoctorInput): Promise<Doctor>
    remove(id: number): Promise<void>
  }
  accounts: {
    list(): Promise<Account[]>
    create(input: AccountInput): Promise<Account>
    update(id: number, input: AccountInput): Promise<Account>
    remove(id: number): Promise<void>
  }
}
