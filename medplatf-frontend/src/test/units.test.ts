import { createHash } from 'node:crypto'
import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import { randomUuid, sha256 } from '../auth/insecure-origin-crypto'
import { errorMessage } from '../lib/api'
import { can } from '../lib/permissions'

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

describe('sha256 fallback', () => {
  it.each([0, 1, 3, 43, 55, 56, 57, 63, 64, 65, 128, 1000])('matches node for %i bytes', (length) => {
    const input = new Uint8Array(length).map((_, index) => (index * 31 + 7) % 256)
    expect(hex(sha256(input))).toBe(createHash('sha256').update(input).digest('hex'))
  })
})

describe('randomUuid fallback', () => {
  it('produces distinct v4 UUIDs', () => {
    const a = randomUuid()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a).not.toBe(randomUuid())
  })
})

describe('permissions mirror Casbin', () => {
  it.each([
    ['ADMIN', 'appointments.book', true],
    ['PATIENT', 'appointments.book', true],
    ['DOCTOR', 'appointments.book', false],
    ['DOCTOR', 'appointments.status', true],
    ['PATIENT', 'appointments.status', false],
    ['PATIENT', 'appointments.delete', true],
    ['DOCTOR', 'appointments.delete', false],
    ['DOCTOR', 'patients.list', true],
    ['PATIENT', 'patients.list', false],
    ['DOCTOR', 'doctors.list', false],
    ['PATIENT', 'doctors.list', true],
    ['DOCTOR', 'accounts.manage', false],
    ['ADMIN', 'accounts.manage', true],
    ['PATIENT', 'appointments.cancel', true],
    ['PATIENT', 'appointments.reschedule', true],
    ['PATIENT', 'appointments.notes', false],
    ['DOCTOR', 'appointments.notes', true],
    ['ADMIN', 'profile.own', false],
    ['PATIENT', 'file.write', false],
    ['DOCTOR', 'file.write', true],
    ['PATIENT', 'file.own', true],
  ] as const)('%s %s = %s', (role, permission, expected) => {
    expect(can(role, permission)).toBe(expected)
  })
})

function failure(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError('failed', undefined, config, undefined, { status, data, statusText: '', headers: {}, config })
}

describe('errorMessage', () => {
  it('explains a network failure', () => {
    expect(errorMessage(new AxiosError('Network Error'))).toMatch(/could not reach the server/)
  })
  it('rewrites a generic 403', () => {
    expect(errorMessage(failure(403, { error: 'Access Denied: insufficient permissions for this action.' })))
      .toBe('Your role does not allow this. Ask an administrator if you need it.')
  })
  it('keeps a specific 403', () => {
    expect(errorMessage(failure(403, { error: 'Access Denied: this is not your appointment.' })))
      .toBe('This is not your appointment.')
  })
  it('shows the server message on a 409', () => {
    expect(errorMessage(failure(409, { error: 'This doctor already has an appointment at that time.' })))
      .toBe('This doctor already has an appointment at that time.')
  })
  it('reads marshmallow field errors', () => {
    expect(errorMessage(failure(400, { appointment_datetime: ['Must be in the future.'] }))).toBe('Must be in the future.')
  })
  it('reads Spring field errors', () => {
    expect(errorMessage(failure(400, { email: 'Email must be a valid email address' }))).toMatch(/valid email/)
  })
})
