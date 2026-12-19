import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addDays, format, isWeekend } from 'date-fns'

const SCREENS = 'test-results/screens'

// Demo accounts start with a temporary password, so the first sign-in shows Keycloak's
// "Update password" screen. This helper signs in with the initial password and completes
// that screen when it appears. Later runs against the same stack use the changed password.
const INITIAL_PASSWORD = 'Passw0rd!'
const CHOSEN_PASSWORD = process.env.E2E_NEW_PASSWORD ?? 'Passw0rd!-chosen-1'

async function login(page: Page, username: string) {
  await page.goto('/')
  await page.waitForURL(/\/realms\/medplatf\/protocol\/openid-connect\/auth/)
  await page.getByLabel('Username or email').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(INITIAL_PASSWORD)
  await page.getByRole('button', { name: 'Sign In' }).click()
  const heading = page.getByRole('heading', { level: 1, name: /Good (morning|afternoon|evening)/ })
  const update = page.getByLabel('New Password', { exact: true })
  const wrong = page.getByText('That username or password is not right.')
  await expect(heading.or(update).or(wrong)).toBeVisible()
  if (await wrong.isVisible()) {
    // The password was already changed by an earlier run.
    await page.getByLabel('Password', { exact: true }).fill(CHOSEN_PASSWORD)
    await page.getByRole('button', { name: 'Sign In' }).click()
  } else if (await update.isVisible()) {
    await update.fill(CHOSEN_PASSWORD)
    await page.getByLabel('Confirm password', { exact: true }).fill(CHOSEN_PASSWORD)
    await page.getByRole('button', { name: /submit/i }).click()
  }
  await expect(heading).toBeVisible()
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(1000)
  await page.screenshot({ path: `${SCREENS}/${name}-desktop.png`, fullPage: true })
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${SCREENS}/${name}-mobile.png`, fullPage: true })
  if (desktop) await page.setViewportSize(desktop)
}

async function nav(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

// Tests build on each other: the patient's booking is what the doctor then updates.
test.describe.configure({ mode: 'serial' })

// A different day per run, so reruns against the same database do not collide.
let slot = addDays(new Date(), 5 + (Math.floor(Date.now() / 1000) % 700))
while (isWeekend(slot)) slot = addDays(slot, 1)
const slotDay = format(slot, 'yyyy-MM-dd')
const slotTime = '10:30'
const note = `e2e ${Date.now()}`

test('admin signs in through Keycloak and does full CRUD', async ({ page }) => {
  await login(page, 'admin1')
  await shoot(page, 'admin-overview')

  await nav(page, 'Accounts')
  const username = `e2e${Date.now()}`
  await page.getByRole('button', { name: 'Add account' }).click()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Email').fill(`${username}@medplatf.test`)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Account added.')).toBeVisible()
  await expect(page.getByText(username, { exact: true })).toBeVisible()
  await shoot(page, 'admin-accounts')

  await nav(page, 'Patients')
  await page.getByRole('button', { name: 'Add patient' }).click()
  await page.getByLabel('Account').selectOption({ label: username })
  await page.getByLabel('Date of birth').fill('1999-03-03')
  await page.getByLabel('Blood type').fill('B+')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Patient added.')).toBeVisible()
  await shoot(page, 'admin-patients')

  await page.getByRole('button', { name: `Edit ${username}` }).click()
  await page.getByLabel('Blood type').fill('AB-')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Patient updated.')).toBeVisible()
  await expect(page.getByText(/AB-/)).toBeVisible()

  // Deleting an account that still has a profile is refused, in words.
  await nav(page, 'Accounts')
  await page.getByRole('button', { name: `Delete ${username}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText(/conflicts with existing records/)).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Keep it' }).click()

  await nav(page, 'Patients')
  await page.getByRole('button', { name: `Delete ${username}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Patient deleted.')).toBeVisible()

  await nav(page, 'Accounts')
  await page.getByRole('button', { name: `Delete ${username}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Account deleted.')).toBeVisible()
  await expect(page.getByText(username, { exact: true })).toHaveCount(0)

  await nav(page, 'Doctors')
  await expect(page.getByText('Dr Leila Ben Salah', { exact: true })).toBeVisible()
  await shoot(page, 'admin-doctors')
})

test('patient books for themselves and is told when a slot is taken', async ({ page }) => {
  await login(page, 'patient1')
  await nav(page, 'Appointments')

  const open = async () => {
    await page.getByRole('button', { name: 'Book appointment' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Patient')).toHaveCount(0)
    await dialog.getByLabel('Doctor').selectOption({ label: 'Dr Leila Ben Salah, General medicine' })
    await dialog.getByLabel('Date').fill(slotDay)
    return dialog
  }

  const dialog = await open()
  await dialog.getByRole('button', { name: slotTime }).click()
  await dialog.getByLabel('Notes').fill(note)
  await shoot(page, 'patient-booking')
  await dialog.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.getByText('Appointment booked.')).toBeVisible()
  await expect(page.locator('#main').getByText(note)).toBeVisible()

  // The picker now shows the slot as taken.
  const again = await open()
  await expect(again.getByRole('button', { name: slotTime })).toBeDisabled()

  // If someone else takes a slot while the picker is open, the server still says no, in words.
  await page.route('**/api/appointments/availability*', (route) => route.fulfill({ json: { busy: [] } }))
  await again.getByLabel('Date').fill(format(addDays(slot, 1), 'yyyy-MM-dd'))
  await again.getByLabel('Date').fill(slotDay)
  await again.getByRole('button', { name: slotTime }).click()
  await again.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.getByText('This doctor already has an appointment at that time.')).toBeVisible()
  await page.unroute('**/api/appointments/availability*')
  await again.getByRole('button', { name: 'Cancel', exact: true }).click()
  await shoot(page, 'patient-appointments')
})

test('patient reschedules, then cancels and keeps the history', async ({ page }) => {
  await login(page, 'patient1')
  await nav(page, 'Appointments')

  const tag = `move ${Date.now()}`
  await page.getByRole('button', { name: 'Book appointment' }).first().click()
  const book = page.getByRole('dialog')
  await book.getByLabel('Doctor').selectOption({ label: 'Dr Nadia Haddad, Cardiology' })
  await book.getByLabel('Date').fill(slotDay)
  await book.getByRole('button', { name: '09:00' }).click()
  await book.getByLabel('Notes').fill(tag)
  await book.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page.getByText('Appointment booked.')).toBeVisible()

  const row = page.getByRole('listitem').filter({ hasText: tag })
  await row.getByRole('button', { name: 'Reschedule appointment' }).click()
  const move = page.getByRole('dialog', { name: 'Reschedule appointment' })
  await move.getByLabel('Date').fill(slotDay)
  await move.getByRole('button', { name: '15:00' }).click()
  await move.getByRole('button', { name: 'Move appointment' }).click()
  await expect(page.getByText('Appointment moved.')).toBeVisible()
  await expect(row).toContainText('15:00')

  await row.getByRole('button', { name: 'Cancel appointment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel appointment' }).click()
  await expect(page.getByText('Appointment cancelled.')).toBeVisible()
  await expect(row).toContainText('Cancelled')
  await expect(row.getByRole('button', { name: 'Reschedule appointment' })).toHaveCount(0)
})

test('patient updates their own profile', async ({ page }) => {
  await login(page, 'patient1')
  await nav(page, 'My profile')
  const history = `Allergy check ${Date.now()}`
  await page.getByLabel('Medical history').fill(history)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Profile saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Medical history')).toHaveValue(history)
  await shoot(page, 'patient-profile')
})

test('patient sees a readable message on forbidden pages and only their own data', async ({ page }) => {
  await login(page, 'patient1')
  await shoot(page, 'patient-overview')

  const nav = page.getByRole('navigation', { name: 'Main' }).first()
  await expect(nav.getByRole('link', { name: 'Accounts' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Patients' })).toHaveCount(0)

  await page.goto('/accounts')
  await expect(page.getByText('Your role cannot open this page')).toBeVisible()
  await shoot(page, 'patient-forbidden')
})

test('doctor changes the status of their own appointment', async ({ page }) => {
  await login(page, 'doctor1')
  await shoot(page, 'doctor-overview')
  await nav(page, 'Appointments')

  const row = page.getByRole('listitem').filter({ hasText: note })
  await expect(row).toContainText(slotTime)
  await row.getByRole('combobox').selectOption('COMPLETED')
  await expect(page.getByText('Status updated.')).toBeVisible()

  await row.getByRole('button', { name: 'Consultation notes' }).click()
  await page.getByRole('dialog').getByLabel('Notes').fill(`Advice for ${note}`)
  await page.getByRole('dialog').getByRole('button', { name: 'Save notes' }).click()
  await expect(page.getByText('Notes saved.')).toBeVisible()

  await page.getByRole('button', { name: 'Completed' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: note })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toHaveCount(0)
  await shoot(page, 'doctor-appointments')
})

test('the patient reads the doctor notes', async ({ page }) => {
  await login(page, 'patient1')
  await nav(page, 'Appointments')
  await expect(page.getByText(`Advice for ${note}`)).toBeVisible()
})

test('every dev account can sign in and sees its own name', async ({ page, context }) => {
  for (const [user, name] of [['admin1', 'Amira'], ['admin2', 'Hichem'], ['doctor1', 'Dr Ben Salah'], ['doctor2', 'Dr Haddad'], ['doctor3', 'Dr Jaziri'], ['doctor4', 'Dr Trabelsi'], ['doctor5', 'Dr Bouazizi'], ['patient1', 'Ahmed'], ['patient2', 'Sami'], ['patient3', 'Fatma'], ['patient4', 'Omar'], ['patient5', 'Ines'], ['patient6', 'Rania']]) {
    await context.clearCookies()
    await login(page, user)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
  }
})

test('the login page is accessible and explains a wrong password', async ({ page }) => {
  await page.goto('/')
  await page.waitForURL(/\/protocol\/openid-connect\/auth/)
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.waitForTimeout(600)
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([])
  await shoot(page, 'login')

  await page.getByLabel('Username or email').fill('patient1')
  await page.getByLabel('Password', { exact: true }).fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That username or password is not right.')).toBeVisible()
  await expect(page.getByLabel('Username or email')).toHaveAttribute('aria-invalid', 'true')
  await page.waitForTimeout(600) // the card fades in, and axe measures contrast as painted
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([])
})

test('a doctor records an allergy and the patient sees it in their file', async ({ page, context }) => {
  const allergy = `Allergy ${Date.now()}`
  await login(page, 'doctor1')
  await nav(page, 'Patients')
  await page.getByRole('link', { name: 'Ahmed Ben Ali' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ahmed Ben Ali' })).toBeVisible()
  await page.getByRole('button', { name: 'Add entry' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill(allergy)
  await page.getByRole('dialog').getByRole('button', { name: 'Add entry' }).click()
  await expect(page.getByText('Entry added.')).toBeVisible()
  await expect(page.getByText(`${allergy}`, { exact: true })).toBeVisible()
  await shoot(page, 'doctor-patient-file')

  await context.clearCookies()
  await login(page, 'patient1')
  await nav(page, 'My file')
  await expect(page.getByText(`${allergy}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add entry' })).toHaveCount(0)
})

test('a doctor changes their hours and patients can no longer book that day', async ({ page, context }) => {
  await login(page, 'doctor4')
  await nav(page, 'My profile')
  await page.getByRole('checkbox', { name: 'Friday' }).uncheck()
  await page.getByRole('button', { name: 'Save hours' }).click()
  await expect(page.getByText('Working hours saved.')).toBeVisible()
  await shoot(page, 'doctor-profile')

  await context.clearCookies()
  await login(page, 'patient3')
  await nav(page, 'Appointments')
  await page.getByRole('button', { name: 'Book appointment' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Specialty').selectOption('Dermatology')
  await dialog.getByLabel('Doctor', { exact: true }).selectOption({ label: 'Dr Salma Trabelsi, Dermatology' })
  let friday = addDays(new Date(), 14)
  while (friday.getDay() !== 5) friday = addDays(friday, 1)
  await dialog.getByLabel('Date').fill(format(friday, 'yyyy-MM-dd'))
  await expect(dialog.getByText('This doctor does not work on this day.')).toBeVisible()
})

test('the admin sees the dashboard, the week view and dark mode', async ({ page }) => {
  await login(page, 'admin1')
  await expect(page.getByRole('heading', { name: 'Clinic activity' })).toBeVisible()

  await page.getByRole('button', { name: 'Switch to dark mode' }).first().click()
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await shoot(page, 'admin-dashboard-dark')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Clinic activity' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await page.getByRole('button', { name: 'Switch to light mode' }).first().click()

  await nav(page, 'Appointments')
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Week view' })).toBeVisible()
  await shoot(page, 'admin-week')
})

test('the session-expired flow offers a new sign-in', async ({ page }) => {
  await login(page, 'patient1')

  // An hour later the access token is stale, and Keycloak refuses to renew it.
  await page.route('**/protocol/openid-connect/token', (route) => route.fulfill({ status: 400, json: { error: 'invalid_grant' } }))
  await page.evaluate(() => {
    const Real = Date
    const shift = 3_600_000
    window.Date = class extends Real {
      constructor(...args: []) {
        if (args.length) super(...args)
        else super(Real.now() + shift)
      }
      static now() {
        return Real.now() + shift
      }
    } as DateConstructor
  })
  await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Appointments' }).click()

  const dialog = page.getByRole('dialog', { name: 'Your session has ended' })
  await expect(dialog).toBeVisible()
  await shoot(page, 'session-expired')

  await page.unroute('**/protocol/openid-connect/token')
  await dialog.getByRole('button', { name: 'Sign in again' }).click()
  await page.waitForURL(/\/(appointments|realms\/medplatf)/)
})

for (const [user, paths] of [
  ['admin1', ['/', '/appointments', '/patients', '/doctors', '/accounts']],
  ['doctor1', ['/', '/appointments', '/patients', '/patients/3', '/profile']],
  ['patient1', ['/', '/appointments', '/doctors', '/my-file', '/profile']],
] as const) {
  test(`axe finds nothing on real data as ${user}`, async ({ page }) => {
    await login(page, user)
    for (const path of paths) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(1000)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
    }
  })
}
