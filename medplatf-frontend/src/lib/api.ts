import axios, { isAxiosError } from 'axios'
import type { Api } from './types'

let current: Api | undefined

export function setApi(api: Api) {
  current = api
}

export function getApi(): Api {
  if (!current) throw new Error('API not initialised')
  return current
}

interface HttpOptions {
  /** Returns a fresh access token, or throws if the session cannot be renewed. */
  getToken(): Promise<string>
  onSessionExpired(): void
}

/** Talks to same-origin /api only. nginx or the Vite proxy adds X-API-Key on the way through. */
export function createHttpApi({ getToken, onSessionExpired }: HttpOptions): Api {
  const http = axios.create({ baseURL: '/api' })

  http.interceptors.request.use(async (config) => {
    try {
      config.headers.Authorization = `Bearer ${await getToken()}`
    } catch {
      onSessionExpired()
      throw new ApiFailure('Your session has ended. Sign in again to carry on.')
    }
    return config
  })

  http.interceptors.response.use(undefined, (error) => {
    // A rejected API key is a server misconfiguration: signing in again would not fix it.
    const apiKeyProblem = /api key/i.test(String(error.response?.data?.error))
    if (error.response?.status === 401 && !apiKeyProblem) onSessionExpired()
    return Promise.reject(error)
  })

  const get = <T>(url: string) => http.get<T>(url).then((r) => r.data)
  const post = <T>(url: string, body: unknown) => http.post<T>(url, body).then((r) => r.data)
  const put = <T>(url: string, body: unknown) => http.put<T>(url, body).then((r) => r.data)
  const del = (url: string) => http.delete(url).then(() => undefined)

  return {
    appointments: {
      list: () => get('/appointments'),
      create: (input) => post('/appointments', input),
      setStatus: (id, status) => put(`/appointments/${id}/status`, { status }),
      reschedule: (id, when) => put(`/appointments/${id}/reschedule`, { appointment_datetime: when }),
      saveDoctorNotes: (id, notes) => put(`/appointments/${id}/doctor-notes`, { doctor_notes: notes }),
      availability: (doctorId, from, to) =>
        http
          .get<{ busy: string[] }>('/appointments/availability', { params: { doctor_id: doctorId, from, to } })
          .then((r) => r.data.busy),
      remove: (id) => del(`/appointments/${id}`),
    },
    patients: {
      list: () => get('/patients'),
      me: () => get('/patients/me'),
      get: (id) => get(`/patients/${id}`),
      file: (id) => get(`/patients/${id}/file`),
      addEntry: (id, input) => post(`/patients/${id}/file/entries`, input),
      removeEntry: (id, entryId) => del(`/patients/${id}/file/entries/${entryId}`),
      create: (input) => post('/patients', input),
      update: (id, input) => put(`/patients/${id}`, input),
      remove: (id) => del(`/patients/${id}`),
    },
    doctors: {
      list: () => get('/doctors'),
      me: () => get('/doctors/me'),
      schedule: (id) => get(`/doctors/${id}/schedule`),
      saveSchedule: (id, days) => put(`/doctors/${id}/schedule`, { days }),
      create: (input) => post('/doctors', input),
      update: (id, input) => put(`/doctors/${id}`, input),
      remove: (id) => del(`/doctors/${id}`),
    },
    accounts: {
      list: () => get('/users'),
      create: (input) => post('/users', input),
      update: (id, input) => put(`/users/${id}`, input),
      remove: (id) => del(`/users/${id}`),
    },
  }
}

/** Turns any failure into a sentence that tells clinic staff what to do next. */
export function errorMessage(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof ApiFailure ? error.message : 'Something went wrong. Try again.'
  }
  if (!error.response) return 'We could not reach the server. Check your connection and try again.'

  const { status, data } = error.response
  const text = serverText(data)

  if (status === 403) {
    const detail = text?.replace(/^Access Denied:\s*/, '')
    if (detail && !detail.startsWith('insufficient')) return capitalise(detail)
    return 'Your role does not allow this. Ask an administrator if you need it.'
  }
  if (status >= 500) return text ?? 'The service is having a problem. Try again in a moment.'
  return text ?? 'That did not work. Check the details and try again.'
}

function serverText(data: unknown): string | undefined {
  if (typeof data === 'string') return data || undefined
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (typeof record.error === 'string') return record.error
    const first = Object.values(record)[0]
    if (typeof first === 'string') return first
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0]
  }
  return undefined
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Thrown by the demo API so that it fails the way the real one does. */
export class ApiFailure extends Error {}
