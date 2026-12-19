import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function scan(page: Page) {
  // Let entrance animations finish: axe measures contrast on what is painted.
  await page.waitForTimeout(900)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
}

const PAGES: [string, string[]][] = [
  ['admin', ['/', '/appointments', '/patients', '/patients/3', '/doctors', '/accounts']],
  ['doctor', ['/', '/appointments', '/patients', '/profile']],
  ['patient', ['/', '/appointments', '/doctors', '/my-file', '/profile', '/accounts']],
]

for (const width of [1280, 390]) {
  for (const [role, paths] of PAGES) {
    for (const path of paths) {
      test(`${role} ${path} at ${width}px has no violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(`${path}?role=${role}`)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await scan(page)
      })
    }
  }
}

for (const [role, paths] of PAGES) {
  for (const path of paths) {
    test(`${role} ${path} in dark mode has no violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.goto(`${path}?role=${role}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
      await scan(page)
    })
  }
}

test('week view has no violations', async ({ page }) => {
  await page.goto('/appointments?role=admin')
  await page.getByRole('button', { name: 'Week' }).click()
  await expect(page.getByRole('region', { name: 'Week view' })).toBeVisible()
  await scan(page)
})

test('booking dialog has no violations', async ({ page }) => {
  await page.goto('/appointments?role=admin')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await scan(page)
})

test('delete confirmation has no violations', async ({ page }) => {
  await page.goto('/appointments?role=admin')
  await page.getByRole('button', { name: 'Delete appointment' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await scan(page)
})

test('the keyboard reaches navigation with a visible focus ring', async ({ page }) => {
  await page.goto('/?role=admin')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Tab')
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle)
  expect(outline).toBe('solid')
})

test('reduced motion leaves a still ECG line', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://localhost:4173' })
  const page = await context.newPage()
  await page.goto('/?role=admin')
  await expect(page.locator('svg[viewBox="0 0 1100 80"] path')).toHaveCount(1)
  await context.close()
})
