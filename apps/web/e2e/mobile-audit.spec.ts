/**
 * Mobile store-readiness audit — 360×800 (the most common low-end Android
 * viewport in Bangladesh) on an emulated slow-3G link, against a real build
 * and the real Supabase backend. For every core screen it asserts:
 *
 *   1. no horizontal overflow (nothing pokes past the 360px edge, except
 *      inside containers that are *meant* to scroll sideways);
 *   2. no uncaught exceptions and no console errors;
 *   3. no raw technical error text (e.g. "PGRST", "TypeError", "fetch failed");
 *   4. Bangla UI uses Bangla digits — any ASCII 0-9 in visible text is a
 *      failure unless it sits in an explicitly English island (lang="en"),
 *      a form field, code, or a URL/e-mail;
 *   5. every visible button/link is at least 40×40 CSS px (44 target, 4px
 *      tolerance for inline text links inside paragraphs, which are excluded);
 *
 * and saves a screenshot to PROOF_DIR (docs/proof/mobile-360 by default).
 *
 * The signed-in part (profile, teacher review queue, account deletion) runs
 * only when E2E_TEACHER_EMAIL / E2E_TEACHER_PASSWORD are set. It touches ONLY
 * drafts whose prompt contains "E2E-QA" and deletes the QA account at the end.
 */
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const PROOF_DIR = process.env.PROOF_DIR ?? path.resolve(process.cwd(), '../../docs/proof/mobile-360')
const TEACHER_EMAIL = process.env.E2E_TEACHER_EMAIL ?? ''
const TEACHER_PASSWORD = process.env.E2E_TEACHER_PASSWORD ?? ''
const THROTTLE = process.env.E2E_NO_THROTTLE ? null : {
  // Chrome DevTools "Slow 3G" preset: 400 ms RTT × 5 (packet-level adjusted), 500 kbit/s.
  offline: false, latency: 2000, downloadThroughput: (500 * 1024) / 8, uploadThroughput: (500 * 1024) / 8,
}

test.use({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'bn-BD' })
test.describe.configure({ mode: 'serial' })
mkdirSync(PROOF_DIR, { recursive: true })

type Problems = { console: string[] }
function watch(page: Page): Problems {
  const p: Problems = { console: [] }
  page.on('pageerror', e => p.console.push(`pageerror: ${e.message}`))
  page.on('console', m => {
    if (m.type() !== 'error') return
    const text = m.text()
    // Browsers log every non-2xx network response; the app handles these and
    // shows a friendly message, which check #3 verifies separately.
    if (/Failed to load resource/.test(text)) return
    p.console.push(text)
  })
  return p
}

async function throttle(page: Page): Promise<CDPSession | null> {
  if (!THROTTLE) return null
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', THROTTLE)
  return cdp
}

/** Runs all in-page checks and returns human-readable violations. */
async function audit(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const W = window.innerWidth
    const doc = document.documentElement
    if (doc.scrollWidth > W + 1) out.push(`page scrollWidth ${doc.scrollWidth} > ${W}`)

    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return false
      const s = getComputedStyle(el)
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05
    }
    const scrollsX = (el: Element | null): boolean => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const ox = getComputedStyle(n).overflowX
        if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && n.scrollWidth >= n.clientWidth) return true
      }
      return false
    }
    const label = (el: Element) => {
      const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
      return `<${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? ` .${el.className.split(' ')[0]}` : ''}> "${t}"`
    }

    // 1. element-level overflow (offscreen drawers are visibility:hidden)
    document.querySelectorAll('.app-shell *').forEach(el => {
      if (!visible(el)) return
      const r = el.getBoundingClientRect()
      if (r.right > W + 1 && !scrollsX(el.parentElement)) out.push(`overflow ${Math.round(r.right)}px: ${label(el)}`)
    })

    // 3. raw technical errors
    const bodyText = document.querySelector('.app-shell')?.textContent ?? ''
    const raw = bodyText.match(/PGRST\d+|TypeError|ReferenceError|fetch failed|Failed to fetch|NetworkError|JWT|violates|duplicate key|\b(?:42501|P0001|23505)\b|undefined|\[object Object\]/)
    if (raw) out.push(`raw error text visible: "${raw[0]}"`)

    // 4. ASCII digits in Bangla UI
    if (document.querySelector('.app-shell')?.getAttribute('lang') === 'bn') {
      const walker = document.createTreeWalker(document.querySelector('.app-shell')!, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? ''
        if (!/[0-9]/.test(text)) continue
        const el = n.parentElement
        if (!el || !visible(el)) continue
        if (el.closest('[lang="en"],input,textarea,select,code,pre,kbd,.md,.ai-answer,.lesson-body,[data-latin]')) continue
        const stripped = text.replace(/https?:\/\/\S+|\S+@\S+\.\S+|\b[\w-]+\.(?:org|com|gov|bd|io|app)\b\S*/g, '')
        if (!/[0-9]/.test(stripped)) continue
        out.push(`ASCII digits in Bangla UI: "${text.trim().slice(0, 60)}" in ${label(el)}`)
      }
    }

    // 5. touch targets (inline links inside running text are exempt, per WCAG 2.5.8)
    document.querySelectorAll('.app-shell button, .app-shell a[href], .app-shell [role="tab"], .app-shell summary').forEach(el => {
      if (!visible(el) || el.closest('p, li, small, .consent, .disclaimer')) return
      const r = el.getBoundingClientRect()
      if (r.width < 40 || r.height < 40) out.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${label(el)}`)
    })
    return [...new Set(out)]
  })
}

async function settle(page: Page) {
  // Wait until no skeleton is visible (data arrived or a friendly fallback replaced it).
  await expect(page.locator('.skeleton:visible')).toHaveCount(0, { timeout: 45_000 })
  await page.waitForTimeout(300)
}

async function check(page: Page, problems: Problems, name: string) {
  await settle(page)
  await page.screenshot({ path: path.join(PROOF_DIR, `${name}.png`) })
  const issues = await audit(page)
  expect.soft(issues, `${name}: layout/i18n audit`).toEqual([])
  expect.soft(problems.console, `${name}: console errors`).toEqual([])
  problems.console.length = 0
}

const open = async (page: Page, hash: string) => {
  await page.evaluate(h => { location.hash = h }, hash)
  await page.waitForTimeout(150)
}

test('core screens at 360×800 on slow 3G (signed out)', async ({ page }) => {
  test.setTimeout(420_000)
  const problems = watch(page)
  await throttle(page)

  const t0 = Date.now()
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('.app-shell')).toBeVisible({ timeout: 60_000 })
  test.info().annotations.push({ type: 'slow-3G first render', description: `${Date.now() - t0} ms` })
  await expect(page.getByTestId('ssc-countdown')).toBeVisible()
  await check(page, problems, '01-home')

  await open(page, '#/dibashala')
  await expect(page.getByTestId('dib-scenarios').or(page.locator('.dib')).first()).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '02-dibashala-voice')

  await open(page, '#/curriculum')
  await expect(page.getByTestId('curriculum-map')).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '03-ssc-2027-syllabus')
  const chapter = page.getByTestId('chapter-row').first()
  if (await chapter.isVisible()) {
    await chapter.locator('button.list-row').click()
    await check(page, problems, '04-syllabus-chapter-actions')
  }

  await open(page, '#/research')
  await expect(page.getByTestId('res-query').or(page.getByTestId('res-tab-papers')).first()).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '05-research-search')

  await open(page, '#/admission')
  await expect(page.locator('[data-testid^="adm-tab-"]').first()).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '06-admission-mock-tests')

  await open(page, '#/practice')
  await expect(page.getByTestId('practice-cq')).toBeVisible()
  await check(page, problems, '07-practice-hub')

  await open(page, '#/cq')
  await expect(page.getByTestId('cq-home')).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '08-creative-questions')

  await open(page, '#/legal')
  await expect(page.getByTestId('legal-index')).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '09-legal-overview')
  await page.getByTestId('legal-privacy').click()
  await expect(page.getByTestId('legal-doc-privacy')).toBeVisible()
  await check(page, problems, '10-legal-privacy')

  await open(page, '#/profile')
  await expect(page.getByTestId('profile-screen')).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '11-profile-signed-out')

  // Bottom tab bar is always reachable and never covers content.
  await expect(page.getByTestId('tab-home')).toBeVisible()
  await page.getByTestId('tab-home').click()
  await expect(page.getByTestId('ssc-countdown')).toBeVisible()

  // Static store pages (linked from Play Console / App Store Connect).
  for (const slug of ['privacy', 'terms', 'delete-account']) {
    const res = await page.goto(`/${slug}`)
    expect(res?.status(), `/${slug}`).toBe(200)
    await expect(page.locator('h1').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: path.join(PROOF_DIR, `12-static-${slug}.png`) })
  }
})

test('teacher review queue + account deletion (signed in)', async ({ page }) => {
  test.skip(!TEACHER_EMAIL || !TEACHER_PASSWORD, 'E2E_TEACHER_EMAIL / E2E_TEACHER_PASSWORD not set')
  test.setTimeout(300_000)
  const problems = watch(page)
  await page.goto('/')
  await page.getByTestId('auth-open').click()
  await page.locator('.auth-form input[type=email]').fill(TEACHER_EMAIL)
  await page.locator('.auth-form input[type=password]').fill(TEACHER_PASSWORD)
  await page.locator('.auth-form button[type=submit]').click()
  await expect(page.locator('.account-email')).toHaveText(TEACHER_EMAIL)
  await throttle(page)

  await page.getByTestId('tab-profile').click()
  await expect(page.getByTestId('open-review-queue')).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '13-profile-teacher')

  await page.getByTestId('open-review-queue').click()
  await expect(page.getByTestId('review-queue')).toBeVisible({ timeout: 60_000 })
  const qa = page.getByTestId('adm-draft').filter({ hasText: 'E2E-QA' }).first()
  await expect(qa).toBeVisible({ timeout: 60_000 })
  await check(page, problems, '14-teacher-review-queue')

  // One-tap reject with a reason chip → undo bar → commits after 5 s.
  await qa.getByTestId('rq-reject').click()
  await qa.getByTestId('rq-reason-off_syllabus').click()
  await expect(page.getByTestId('rq-undo')).toBeVisible()
  await page.screenshot({ path: path.join(PROOF_DIR, '15-teacher-reject-undo.png') })
  await expect(page.getByTestId('rq-undo')).toBeHidden({ timeout: 20_000 })
  await expect(page.getByTestId('adm-draft').filter({ hasText: 'E2E-QA' })).toHaveCount(0)
  expect.soft(problems.console).toEqual([])

  // In-app account deletion (Play + App Store requirement) — removes the QA user.
  await page.getByTestId('tab-profile').click()
  await page.getByTestId('delete-account').click()
  await expect(page.getByTestId('delete-sheet')).toBeVisible()
  await page.getByTestId('delete-password').fill(TEACHER_PASSWORD)
  await page.getByTestId('delete-word').fill('DELETE')
  await page.screenshot({ path: path.join(PROOF_DIR, '16-delete-account.png') })
  await page.getByTestId('delete-confirm').click()
  await expect(page.getByTestId('auth-open')).toBeVisible({ timeout: 60_000 })
  // The deleted credentials must no longer work.
  await page.getByTestId('auth-open').click()
  await page.locator('.auth-form input[type=email]').fill(TEACHER_EMAIL)
  await page.locator('.auth-form input[type=password]').fill(TEACHER_PASSWORD)
  await page.locator('.auth-form button[type=submit]').click()
  await expect(page.locator('.auth-sheet .friendly-error')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.account-email')).toHaveCount(0)
})
