# Mobile proof — 360×800, slow 3G (production)

Captured 28 Nov 2026 (US/Eastern) against https://dibasala.vercel.app after release 1.0 (commit 00c4c2d) by
`apps/web/e2e/mobile-audit.spec.ts` on Pixel 7 emulation, 360×800 @2x, CDP throttling 2000 ms latency /
500 kbps. Each screen is checked for horizontal overflow, console errors, raw technical error text,
ASCII digits inside Bangla UI and touch targets under 40 px; the test fails on any finding.

Signed-in screens (teacher review queue, profile actions, account deletion: files 13–16) are produced
only when `E2E_TEACHER_EMAIL` / `E2E_TEACHER_PASSWORD` are set, and are not included in this capture.

Reproduce: `cd apps/web && E2E_BASE_URL=https://dibasala.vercel.app npx playwright test e2e/mobile-audit.spec.ts`
