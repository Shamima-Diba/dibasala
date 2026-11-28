/**
 * Real offline learning journey (no mocks, real Supabase backend):
 *   sign in → download SSC Physics → lose connectivity → reload the app from
 *   the service worker → read a lesson → mark it complete → take a quiz
 *   (queued) → reconnect → outbox syncs → server-graded XP appears →
 *   review cards from wrong answers are due → answer one.
 *
 * Requires a dedicated QA learner: E2E_EMAIL / E2E_PASSWORD.
 */
import { expect, test, type Page } from '@playwright/test'

const EMAIL = process.env.E2E_EMAIL ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? ''
const COURSE = 'force-and-motion'

// The stat renders Bangla digits in bn mode; map ০-৯ → 0-9 before parsing.
const toAscii = (s: string) => s.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
const xpOf = async (page: Page) => Number(toAscii((await page.getByTestId('stat-xp').textContent()) ?? '').replace(/\D/g, '') || 0)

async function goTab(page: Page, id: string) {
  const menu = page.getByTestId('menu')
  if (await menu.isVisible()) await menu.click()
  await page.getByTestId(`nav-${id}`).click()
}

test.skip(!EMAIL || !PASSWORD, 'E2E_EMAIL and E2E_PASSWORD are required')

test('offline download → study → quiz → sync → XP and review cards', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker?.ready
    return !!reg?.active
  }, null, { timeout: 30_000 })

  // Sign in.
  await page.getByTestId('auth-open').click()
  await page.locator('.auth-form input[type=email]').fill(EMAIL)
  await page.locator('.auth-form input[type=password]').fill(PASSWORD)
  await page.locator('.auth-form button[type=submit]').click()
  await expect(page.locator('.account-email')).toHaveText(EMAIL)
  await expect(page.getByTestId('stat-xp')).not.toHaveText('—')
  const xpBefore = await xpOf(page)

  // 1. Download the course for offline use.
  await goTab(page, 'offline')
  const row = page.getByTestId(`offline-course-${COURSE}`)
  await expect(row).toBeVisible()
  if (await row.getByTestId('bundle-download').isVisible()) await row.getByTestId('bundle-download').click()
  await expect(row.getByTestId('bundle-ready')).toBeVisible()

  // 2. Go offline and reload: the app must boot from the service worker.
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('offline-banner')).toBeVisible()
  await expect(page.locator('.account-email')).toHaveText(EMAIL) // session restored offline (element is CSS-hidden on phones)

  // 3. Read a lesson from the bundle and mark it complete (queued).
  await goTab(page, 'learn')
  await page.locator(`[data-testid=course-${COURSE}]:visible`).getByTestId('course-cta').click()
  await page.getByTestId('lesson-item').first().click()
  await expect(page.getByTestId('lesson-body')).toContainText(/\S{10,}/)
  await page.getByTestId('mark-complete').click()
  await expect(page.getByTestId('lesson-done')).toBeVisible()
  await page.locator('.ai-sheet .ai-head button').click()

  // 4. Take a quiz offline: choose option A everywhere (some will be wrong).
  await goTab(page, 'home')
  await page.getByTestId('quiz-launch').click()
  await page.getByTestId('quiz-item').first().click()
  const fieldsets = page.locator('.ai-sheet fieldset')
  await expect(fieldsets.first()).toBeVisible()
  const n = await fieldsets.count()
  for (let i = 0; i < n; i++) await fieldsets.nth(i).locator('label').first().click()
  await page.getByTestId('quiz-submit').click()
  await expect(page.getByTestId('quiz-queued')).toBeVisible()
  await page.locator('.ai-sheet .ai-head button').click()
  await expect(page.getByTestId('offline-banner')).toContainText(/[2২]/)

  // 5. Reconnect: the outbox flushes automatically and the server grades it.
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.locator('.toast').filter({ hasText: /XP|সিঙ্ক|Synced/ })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('offline-banner')).toBeHidden()
  await expect.poll(() => xpOf(page), { timeout: 20_000 }).toBeGreaterThan(xpBefore)

  // 6. Wrong answers became review cards; answer one.
  await goTab(page, 'review')
  const card = page.getByTestId('review-card')
  await expect(card).toBeVisible()
  await card.locator('.rv-option').first().click()
  await card.getByTestId('review-submit').click()
  await expect(card.locator('.rv-feedback')).toBeVisible()
  await page.screenshot({ path: 'e2e-artifacts/review-after-sync.png', fullPage: false })
})
