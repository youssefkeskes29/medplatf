import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays, format, isWeekend } from 'date-fns'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { App } from '../App'
import { SessionContext } from '../auth/session'
import { setApi } from '../lib/api'
import { createMockApi } from '../lib/mock'
import type { Role } from '../lib/types'

function open(role: Role, path = '/', sessionExpired = false) {
  setApi(createMockApi(() => role))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SessionContext.Provider value={{ role, name: 'Sam', signOut: () => undefined, signInAgain: () => undefined }}>
          <App sessionExpired={sessionExpired} />
        </SessionContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** The first Monday-to-Friday day at least this far ahead, when the demo doctors work. */
function weekday(offset: number) {
  let day = addDays(new Date(), offset)
  while (isWeekend(day)) day = addDays(day, 1)
  return day
}

const navLabels = () => within(screen.getAllByRole('navigation')[0]).getAllByRole('link').map((link) => link.textContent)

describe('navigation follows the role', () => {
  it.each<[Role, string[]]>([
    ['ADMIN', ['Overview', 'Appointments', 'Patients', 'Doctors', 'Accounts']],
    ['DOCTOR', ['Overview', 'Appointments', 'Patients', 'My profile']],
    ['PATIENT', ['Overview', 'Appointments', 'Doctors', 'My file', 'My profile']],
  ])('%s', async (role, expected) => {
    open(role)
    await screen.findByRole('heading', { name: /Sam/ })
    expect(navLabels()).toEqual(expected)
  })
})

describe('pages', () => {
  it('overview greets and shows the schedule', async () => {
    open('PATIENT')
    expect(await screen.findByRole('heading', { name: /Sam/ })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Schedule' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText(/With Dr/).length).toBeGreaterThan(0))
  })

  it('blocks a page the role cannot open with a readable message', async () => {
    open('PATIENT', '/accounts')
    expect(await screen.findByText('Your role cannot open this page')).toBeInTheDocument()
  })

  it('offers booking to a patient but not a doctor', async () => {
    open('PATIENT', '/appointments')
    expect(await screen.findByRole('button', { name: /Book appointment/ })).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Status of/)).not.toBeInTheDocument()
  })

  it('offers status changes to a doctor but not booking or deleting', async () => {
    open('DOCTOR', '/appointments')
    expect((await screen.findAllByLabelText(/^Status of/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Book appointment/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete appointment' })).not.toBeInTheDocument()
  })

  it('the doctor list is read-only for a patient', async () => {
    open('PATIENT', '/doctors')
    expect(await screen.findByText('Dr Leila Ben Salah')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add doctor/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
  })

  it('searches a list and offers to clear an empty result', async () => {
    const user = userEvent.setup()
    open('ADMIN', '/patients')
    await screen.findByText('Ahmed Ben Ali')
    await user.type(screen.getByRole('searchbox'), 'zzz')
    expect(await screen.findByRole('button', { name: 'Clear search' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Ahmed Ben Ali')).not.toBeInTheDocument())
  })

  it('shows the session-expired dialog', async () => {
    open('ADMIN', '/', true)
    expect(await screen.findByRole('dialog', { name: 'Your session has ended' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeInTheDocument()
  })

  it('only leaves the session-expired dialog when the user chooses to', async () => {
    const user = userEvent.setup()
    let redirects = 0
    setApi(createMockApi(() => 'ADMIN'))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SessionContext.Provider value={{ role: 'ADMIN', name: 'Sam', signOut: () => undefined, signInAgain: () => { redirects++ } }}>
            <App sessionExpired />
          </SessionContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const dialog = await screen.findByRole('dialog', { name: 'Your session has ended' })
    await user.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()
    expect(redirects).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(redirects).toBe(1)
  })
})

describe('booking', () => {
  const day = format(weekday(2), 'yyyy-MM-dd')

  async function startBooking() {
    const user = userEvent.setup()
    open('PATIENT', '/appointments')
    await user.click(await screen.findByRole('button', { name: /Book appointment/ }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('option', { name: /Leila/ })
    await user.selectOptions(within(dialog).getByLabelText('Doctor'), '2')
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: day } })
    await within(dialog).findByRole('button', { name: '10:00' })
    return { user, dialog }
  }

  it('never asks a patient who they are', async () => {
    const { dialog } = await startBooking()
    expect(within(dialog).queryByLabelText('Patient')).not.toBeInTheDocument()
  })

  it('asks for a doctor before showing times', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/appointments')
    await user.click(await screen.findByRole('button', { name: /Book appointment/ }))
    expect(await screen.findByText('Choose a doctor to see free times.')).toBeInTheDocument()
  })

  it('needs a time before booking', async () => {
    const { dialog } = await startBooking()
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    expect(await within(dialog).findByText('Choose a time.')).toBeInTheDocument()
  })

  it('offers no times on a day in the past', async () => {
    const { dialog } = await startBooking()
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2020-01-01' } })
    expect(await within(dialog).findByText('No free times on this day. Try another day.')).toBeInTheDocument()
  })

  it('books, and the slot then shows as taken', async () => {
    const { user, dialog } = await startBooking()
    await user.click(within(dialog).getByRole('button', { name: '10:00' }))
    await user.click(within(dialog).getByRole('button', { name: 'Book' }))
    expect(await screen.findByText('Appointment booked.')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: /Book appointment/ }))
    const again = await screen.findByRole('dialog')
    await user.selectOptions(within(again).getByLabelText('Doctor'), '2')
    fireEvent.change(within(again).getByLabelText('Date'), { target: { value: day } })
    expect(await within(again).findByRole('button', { name: '10:00' })).toBeDisabled()
  })
})

describe('managing an appointment', () => {
  it('lets a patient cancel, keeping the appointment listed', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/appointments')
    await user.click((await screen.findAllByRole('button', { name: 'Cancel appointment' }))[0])
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel appointment' }))
    expect(await screen.findByText('Appointment cancelled.')).toBeInTheDocument()
    expect((await screen.findAllByText('Cancelled')).length).toBeGreaterThan(1)
  })

  it('does not offer cancel or reschedule on a finished appointment', async () => {
    open('PATIENT', '/appointments')
    await screen.findAllByRole('button', { name: 'Reschedule appointment' })
    const finished = screen.getByText('Annual check-up').closest('li') as HTMLElement
    expect(within(finished).queryByRole('button', { name: 'Reschedule appointment' })).not.toBeInTheDocument()
    expect(within(finished).queryByRole('button', { name: 'Cancel appointment' })).not.toBeInTheDocument()
  })

  it('moves an appointment to a free time', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/appointments')
    await user.click((await screen.findAllByRole('button', { name: 'Reschedule appointment' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Reschedule appointment' })
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: format(weekday(4), 'yyyy-MM-dd') } })
    await user.click(await within(dialog).findByRole('button', { name: '14:30' }))
    await user.click(within(dialog).getByRole('button', { name: 'Move appointment' }))
    expect(await screen.findByText('Appointment moved.')).toBeInTheDocument()
  })

  it('lets a doctor save notes, which then show on the appointment', async () => {
    const user = userEvent.setup()
    open('DOCTOR', '/appointments')
    await user.click((await screen.findAllByRole('button', { name: 'Consultation notes' }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Consultation notes' })
    await user.type(within(dialog).getByLabelText('Notes'), 'Rest for a week.')
    await user.click(within(dialog).getByRole('button', { name: 'Save notes' }))
    expect(await screen.findByText('Rest for a week.')).toBeInTheDocument()
  })

  it('does not offer consultation notes to a patient', async () => {
    open('PATIENT', '/appointments')
    await screen.findAllByRole('button', { name: 'Reschedule appointment' })
    expect(screen.queryByRole('button', { name: 'Consultation notes' })).not.toBeInTheDocument()
  })
})

describe('my profile', () => {
  it('lets a patient edit their own details', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/profile')
    const blood = await screen.findByLabelText('Blood type')
    expect(blood).toHaveValue('O+')
    await user.clear(blood)
    await user.type(blood, 'B-')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  })

  it('lets a doctor edit their own details', async () => {
    open('DOCTOR', '/profile')
    expect(await screen.findByLabelText('Licence number')).toHaveValue('TN-DOC-0001')
  })

  it('is not available to an admin', async () => {
    open('ADMIN', '/profile')
    expect(await screen.findByText('Your role cannot open this page')).toBeInTheDocument()
  })
})

describe('working hours', () => {
  it('says when the doctor does not work that day', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/appointments')
    await user.click(await screen.findByRole('button', { name: /Book appointment/ }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('option', { name: /Leila/ })
    await user.selectOptions(within(dialog).getByLabelText('Doctor'), '2')
    let sunday = new Date()
    while (sunday.getDay() !== 0) sunday = addDays(sunday, 1)
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: format(addDays(sunday, 7), 'yyyy-MM-dd') } })
    expect(await within(dialog).findByText('This doctor does not work on this day. Try another day.')).toBeInTheDocument()
  })

  it('lets a doctor change their hours', async () => {
    const user = userEvent.setup()
    open('DOCTOR', '/profile')
    await user.click(await screen.findByRole('checkbox', { name: 'Saturday' }))
    await user.click(screen.getByRole('button', { name: 'Save hours' }))
    expect(await screen.findByText('Working hours saved.')).toBeInTheDocument()
  })
})

describe('patient file', () => {
  it('lets a doctor add an entry', async () => {
    const user = userEvent.setup()
    open('DOCTOR', '/patients/3')
    await user.click(await screen.findByRole('button', { name: /Add entry/ }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Title'), 'Latex')
    await user.click(within(dialog).getByRole('button', { name: 'Add entry' }))
    expect(await screen.findByText('Latex')).toBeInTheDocument()
  })

  it('is read-only for the patient', async () => {
    open('PATIENT', '/my-file')
    expect(await screen.findByText('Pollen')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add entry/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
  })

  it('does not let a patient open the staff route', async () => {
    open('PATIENT', '/patients/3')
    expect(await screen.findByText('Your role cannot open this page')).toBeInTheDocument()
  })
})

describe('the admin dashboard', () => {
  it('appears for an admin', async () => {
    open('ADMIN')
    expect(await screen.findByRole('heading', { name: 'Clinic activity' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Appointments per week' })).toBeInTheDocument()
  })

  it('does not appear for a doctor', async () => {
    open('DOCTOR')
    await screen.findByRole('heading', { name: 'Schedule' })
    expect(screen.queryByRole('heading', { name: 'Clinic activity' })).not.toBeInTheDocument()
  })
})

describe('other views', () => {
  it('switches to the week calendar', async () => {
    const user = userEvent.setup()
    open('ADMIN', '/appointments')
    await user.click(await screen.findByRole('button', { name: 'Week' }))
    expect(await screen.findByRole('region', { name: 'Week view' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(await screen.findByRole('button', { name: 'This week' })).toBeInTheDocument()
  })

  it('filters doctors by specialty', async () => {
    const user = userEvent.setup()
    open('PATIENT', '/doctors')
    await user.click(await screen.findByRole('button', { name: 'Cardiology' }))
    expect(await screen.findByText('Dr Nadia Haddad')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Dr Leila Ben Salah')).not.toBeInTheDocument())
  })

  it('switches the theme and remembers it', async () => {
    const user = userEvent.setup()
    document.documentElement.dataset.theme = 'light'
    open('ADMIN')
    await user.click((await screen.findAllByRole('button', { name: 'Switch to dark mode' }))[0])
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('medplatf-theme')).toBe('dark')
    document.documentElement.dataset.theme = 'light'
    localStorage.clear()
  })
})
