import type { Role } from './types'

/**
 * Mirrors the Casbin policies of both backends. This only decides what the UI offers;
 * the servers enforce the rules. Keep it in step with:
 *   medplatf-user-service/src/main/resources/casbin/policy.csv
 *   medplatf-appointment-service/app/authz/policy.csv
 */
const RULES = {
  'appointments.book': ['ADMIN', 'PATIENT'],
  'appointments.status': ['ADMIN', 'DOCTOR'],
  'appointments.delete': ['ADMIN', 'PATIENT'],
  'appointments.cancel': ['PATIENT'],
  'appointments.reschedule': ['ADMIN', 'DOCTOR', 'PATIENT'],
  'appointments.notes': ['ADMIN', 'DOCTOR'],
  'profile.own': ['DOCTOR', 'PATIENT'],
  'file.own': ['PATIENT'],
  'file.write': ['ADMIN', 'DOCTOR'],
  'patients.list': ['ADMIN', 'DOCTOR'],
  'patients.manage': ['ADMIN'],
  'doctors.list': ['ADMIN', 'PATIENT'],
  'doctors.manage': ['ADMIN'],
  'accounts.manage': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>

export type Permission = keyof typeof RULES

export function can(role: Role, permission: Permission): boolean {
  return (RULES[permission] as readonly Role[]).includes(role)
}
