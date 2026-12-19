import { expect, test } from '@playwright/test'

// Plain HTTP on a non-localhost address, like the lab VM. Run with BASE_URL pointing at
// such an address, plus E2E_USER and E2E_PASSWORD for an ADMIN login.
test('sign-in works on a plain HTTP origin', async ({ page }) => {
  await page.goto('/')
  await page.waitForURL(/\/realms\/medplatf\/protocol\/openid-connect\/auth/)
  await page.getByLabel('Username or email').fill(process.env.E2E_USER as string)
  await page.getByLabel('Password', { exact: true }).fill(process.env.E2E_PASSWORD as string)
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/)

  // The point of the test: the browser really did withhold the secure-context APIs.
  expect(await page.evaluate(() => window.isSecureContext)).toBe(false)

  await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Accounts' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Accounts' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
