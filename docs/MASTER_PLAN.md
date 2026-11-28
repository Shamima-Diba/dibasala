# DIBASALA — Master Plan, Architecture Blueprint and Phase 1 Proof

Status date: 28 November 2026. This document covers three things. It explains why DIBASALA is built the way it is (the research), what we are building (the architecture), and in what order (the roadmap). It also records what has already been implemented and verified against the live production stack (the proof).

---

## 1. Research: the problem in numbers

### 1.1 Connectivity is wide but shallow

| Fact | Value | Source |
|---|---|---|
| Internet subscriptions (BTRC, end of June 2026) | 135.94 M, of which 120.84 M mobile | [Financial Express](https://today.thefinancialexpress.com.bd/trade-market/internet-subscriber-growth-outpaces-mobile-connections-in-h1-1785688642) |
| Internet subscriptions (Sept 2026) | 137.81 M, of which 122.26 M mobile internet | [Voice7 News](https://www.voice7news.tv/technology/news/35919) |
| 4G subscribers | ~110 M | [Financial Express](https://today.thefinancialexpress.com.bd/print/ict-use-rises-as-smartphone-tv-ownership-expands-1790010148) |
| Individuals using the internet (BBS, Apr–Jun 2026) | 59.2% | [TBS News](https://www.tbsnews.net/bangladesh/telecom/internet-mobile-phone-use-rises-bangladesh-bbs-1548361) |
| Households with a smartphone / with internet access | 75.1% / 58.2% | [TBS News](https://www.tbsnews.net/bangladesh/telecom/internet-mobile-phone-use-rises-bangladesh-bbs-1548361) |
| People still offline | "4 in 10" | [New Age](https://www.newagebd.net/post/country/314732/internet-use-rises-yet-4-in-10-bangladeshis-offline-bbs) |
| Individuals owning a mobile phone (Sept 2025) | 56.5% | [The Daily Star](https://www.thedailystar.net/business/news/half-bangladeshis-still-offline-despite-rapid-digital-expansion-4062451) |

Subscriptions are counted per SIM, not per person. A typical student reaches the internet through a shared family smartphone that is often an entry-level Android device. Data comes in small, prepaid bundles, and the connection drops in and out. From this we draw three hard design constraints:

1. **Offline-first, not offline-tolerant.** Every learning loop (read, practise, revise) must complete with zero network. Syncing is opportunistic.
2. **Byte budget.** NCTB textbook PDFs are huge. For example, the SSC Physics book is about 105 MB and 366 pages ([nctbbooks.com](https://nctbbooks.com/categories/ssc-science-group/)). We ship structured text bundles measured in kilobytes, not PDFs.
3. **Shared devices.** Offline data and queued writes are bound to a user id. A sibling who signs in on the same phone must never sync or see another learner's work.

### 1.2 Curriculum is the product

- SSC 2026 uses a short syllabus ([nctbbook.com](https://nctbbook.com/ssc-2026-short-syllabus/)). The NCTB publishes the official 2026 textbook list ([NCTB portal](http://nctb.portal.gov.bd/pages/static-pages/695b98afc4774958d7b7044c)).
- Textbooks are being revised for 2027, and a full curriculum revision follows in 2028 ([Prothom Alo](https://en.prothomalo.com/bangladesh/s80v8ysma3), [TBS News](https://www.tbsnews.net/bangladesh/education/nctb-promises-textbooks-new-year-over-one-third-yet-go-printers-1554736)). As a result, the curriculum is versioned data (`curriculum_subjects`, `curriculum_chapters` with `curriculum_year`). It is not hard-coded UI, and bundles carry a content hash so devices pick up revisions automatically.
- About 10 M students are in grades 6–10 ([Business Inspection BD](https://businessinspection.com.bd/the-journey-of-edtech-in-bd/)).

### 1.3 Market: where existing apps leave a gap

| Player | Scale | Source |
|---|---|---|
| 10 Minute School | 50,000+ paying students, Tk 50 crore+ revenue | [The Daily Star](https://www.thedailystar.net/business/news/edtech-startups-look-beyond-user-growth-4311476) |
| Shikho | 4 M registered, 600 K monthly, 68% outside major cities | [The Daily Star](https://www.thedailystar.net/business/news/edtech-startups-look-beyond-user-growth-4311476) |
| Chorcha | 2.5 M users, 500 K MAU | [The Daily Star](https://www.thedailystar.net/business/news/edtech-startups-look-beyond-user-growth-4311476) |
| Offline coaching market | Tk 25,000 crore | [The Daily Star](https://www.thedailystar.net/business/news/edtech-startups-look-beyond-user-growth-4311476) |

Only 18.7% of children took part in remote learning, and the sector is pivoting toward offline and hybrid models ([The Daily Star](https://www.thedailystar.net/tech-startup/news/the-edtech-dilemma-understanding-the-pivot-towards-offline-models-3647741)). Operators already zero-rate some EdTech traffic, for example Grameenphone bundles for Shikho ([entrepreneurs.bd](https://entrepreneurs.bd/blog/edtech-bangladesh)).

Incumbents are video-heavy. DIBASALA differentiates on four points:

- text-plus-practice bundles that work fully offline
- spaced repetition built from each learner's own mistakes
- server-graded quizzes that cannot be cheated offline
- an AI tutor grounded in the exact NCTB lesson

All of it is free at the core.

---

## 2. Architecture blueprint

```
 ┌───────────── Device (PWA in browser, or Capacitor Android shell) ─────────────┐
 │  React 19 UI (Bangla-first, Hind Siliguri self-hosted, no CDN fonts)           │
 │   ├─ Service worker (Workbox, precache app shell ≈ 860 KiB, prompt-to-update)  │
 │   ├─ IndexedDB  bundles  : course bundle JSON (lessons + quizzes, NO answers)  │
 │   │             outbox   : queued writes {kind, payload, userId, attempts}     │
 │   │             meta     : curriculum map cache, bundle versions               │
 │   └─ Outbox flusher: Web Locks (one tab), owner check, backoff 30 s → 6 h,     │
 │                      dead-letter on permanent errors, keep on 28000 (auth)     │
 └───────────────────────────────┬───────────────────────────────────────────────┘
                                 │ HTTPS (only when online)
 ┌───────────────────────────────▼───────────────── Supabase (PG17) ─────────────┐
 │  Auth (email/password) → JWT                                                   │
 │  RLS on every table: learners read/write only their own rows                   │
 │  SECURITY DEFINER RPCs (the ONLY write path for scoring/XP):                   │
 │   get_course_bundle · get_bundle_versions · submit_quiz_attempt_v2 (idempotent │
 │   by client_attempt_id, server-side grading, 20/day limit) · get_due_reviews · │
 │   answer_review (Leitner 1–6) · complete_lesson · my_learning_summary          │
 │  Edge Function ai-tutor (verify_jwt, origin allowlist, quota, lesson-grounded, │
 │   Bangla NCTB guardrail system prompt, Gemini safety settings)                 │
 └────────────────────────────────────────────────────────────────────────────────┘
 Delivery: GitHub → CI (unit tests, build, bundle budget, optional live E2E)
           → Vercel (PWA, immutable assets, no-cache sw.js, security headers)
           → GitHub Actions Android (debug APK always; signed AAB with keystore)
```

### 2.1 Key decisions

| Decision | Why |
|---|---|
| Answer keys never leave the server | An offline quiz is graded only when it syncs, so a learner cannot read the answers out of IndexedDB. Test T4 ("oracle check") enforces this. |
| `client_attempt_id` idempotency | Flaky networks resend requests. A retried sync must not double-count XP or attempts (test T2). |
| XP is only written by RPCs | Forged inserts into `xp_events` and `review_cards` are rejected by RLS (test T5). |
| Leitner boxes (1, 3, 7, 16, 35 days; box 6 = mastered) | Cheap to compute on-device and on-server. Proven retention gains without ML infrastructure. |
| Capacitor rather than a rewrite | One codebase. The APK bundles `dist/`, so the app works on first launch with no network. |
| Self-hosted fonts | Google Fonts fail offline and cost data. Bengali subsets are precached. |

---

## 3. Phased roadmap

| Phase | Scope | Exit gate |
|---|---|---|
| **1. Offline core (DONE, this release)** | Offline bundles, outbox sync, server-graded quizzes, spaced review, curriculum map (8 subjects / 51 chapters, 2026), XP and streak, grounded AI tutor, PWA, Android build pipeline | SQL acceptance suite, 14 unit tests and live E2E all green (Section 5) |
| **1b. dibashala English + earned Premium + SSC 2027 (DONE)** | AI speaking partner, Ask, offline listening, token economy (no payments), grounded deep research, 2027 full-syllabus map, exam timetable, English 2nd-paper course. See [`DIBASHALA_ENGLISH_PLAN.md`](DIBASHALA_ENGLISH_PLAN.md) | `dibashala_tokens_research.sql` green; live speaking/ask/research run |
| 2. Content scale | Lesson authoring pipeline (Markdown → review → publish) for SSC Physics, Chemistry, Math and English, all chapters. Bundle delta updates. Image assets as WebP ≤ 60 KB | Every chapter in the 2026 short syllabus has ≥ 1 lesson and ≥ 10 MCQs, each reviewed by a subject teacher |
| 3. Engagement | Daily goal, streak freeze, weekly report for parents (SMS), class leaderboards (opt-in) | D7 retention ≥ 25% in a pilot of 300 students |
| 4. Teachers and schools | Teacher dashboard (read-only aggregates via RLS views), assignment codes, offline sync for class tablets | 3 pilot schools outside Dhaka |
| 5. Distribution | Play Store release (signed AAB), operator zero-rating talks, APK sideload via Bluetooth/ShareIt-style sharing | Play Store listing live, crash-free sessions ≥ 99.5% |
| 6. 2027/2028 curriculum | Re-map content to the revised NCTB books (`curriculum_year` = 2027/2028). Bundle versions roll forward automatically | Migration plus bundle refresh verified on devices that were offline for 30 days |

### 3.1 KPIs

- Offline-capable session share ≥ 60%.
- Sync success within 24 h of reconnecting ≥ 98%. Dead-letter rate < 0.5%.
- Main JS ≤ 120 KB gzip (enforced in CI; currently 92 KB). First launch from cache under 2 s on a mid-range Android phone.
- Review cards mastered per active learner per week. Quiz pass rate improvement between first and third attempt.

### 3.2 Release gates (every PR)

1. `npm test` (Vitest) passes.
2. `npm run build` passes (tsc and Vite), and the main chunk stays within the gzip budget.
3. The SQL acceptance suite `supabase/tests/phase1_offline_srs_rls.sql` prints `ALL PHASE 1 CHECKS PASSED`. It runs in a transaction and rolls back.
4. Live E2E `e2e/offline-journey.spec.ts` passes (CI runs it when the `E2E_EMAIL`/`E2E_PASSWORD` secrets are set).
5. The Supabase security advisor shows no new ERROR-level findings.
6. The Android workflow produces an APK.

---

## 4. What was implemented

- **Database:** migration `supabase/migrations/20261128174708_offline_curriculum_spaced_review.sql`, applied live:
  - curriculum tables and data
  - `review_cards`
  - idempotent quiz attempts and `source`
  - the eight RPCs listed above
  - RLS fixes from the advisor

  Also added: `20261028085240_harden_ai_quota_counter.sql`, pulled from the live history so the repo matches production.
- **Edge Function `ai-tutor` (v28):**
  - grounds answers in the lesson text, read through RLS
  - keeps the last six messages of the conversation
  - Bangla NCTB guardrail system prompt and safety settings
  - persists the exchange through a service-role-only RPC
  - CORS allowlist extended for Capacitor (`https://localhost`, `capacitor://localhost`)
- **Web app (`apps/web`):**
  - offline stores: `offlineDb.ts`, `bundles.ts`, `outbox.ts`
  - safe Markdown renderer (no `dangerouslySetInnerHTML`)
  - Offline Center, Review session, Curriculum map
  - PWA install and update prompts
  - offline banner with pending-count
  - session restored offline (the server check runs only when online, and network errors never sign the learner out)
  - scrollable bottom sheets, and toasts that never block taps
- **Delivery:**
  - `vercel.json`: no-cache `sw.js`, immutable assets, security headers
  - CI: tests, build and budget, plus the optional E2E job
  - `capacitor.config.ts` (`bd.dibasala.app`) and `.github/workflows/android.yml`: debug APK, and a signed AAB when keystore secrets exist

---

## 5. Proof (real outputs, 28 Nov 2026)

| Check | Result |
|---|---|
| SQL acceptance suite T1–T8 (anon access, idempotency, review cards, answer-oracle check, forged writes, validation, XP once, complete_lesson, summary, cross-user isolation) | `ALL PHASE 1 CHECKS PASSED`, both in the dry run before applying and live after applying |
| Vitest | 4 files, **14/14 passed** |
| Build | tsc OK. Main chunk 92 KB gzip. Precache 26 entries / 860 KiB |
| Playwright E2E on Pixel 7 emulation, live Supabase | **1 passed (27 s)**. Steps: sign in → download course → go offline → reload (service worker serves the app, session restored) → read lesson and mark complete (queued) → take quiz (queued, banner shows 2 pending) → reconnect → outbox flushes → XP increases → answer review card |
| Database state after E2E | 1 `quiz_attempts` row with `source = offline_sync`, graded on the server at 5/16 (31%). **11 review cards** (one per wrong answer). 1 `lesson_progress` row. `xp_events`: `lesson_completed` +10 |
| ai-tutor CORS / auth | 204 for allowed origins, 403 for `evil.example`, 401 with no JWT, 401 "Invalid session" with the anon key |
| Screenshot | `docs/proof/review-after-sync.png`: a review card created from an offline mistake, after sync |

The QA account used for the E2E was deleted after the run. To rerun the E2E, create a QA learner and set `E2E_EMAIL`/`E2E_PASSWORD`.

### Bugs found by the real E2E and fixed

1. When the app started offline, `auth.getUser()` failed on the network and **signed the learner out**. Now the local session is restored first, and the server check runs only when online.
2. On phones, the quiz bottom sheet could not scroll, so questions beyond the first screen and the submit button were unreachable. Sheets now scroll internally with a sticky header.
3. Toasts intercepted taps on quiz options. Toasts are now `pointer-events: none` except for their own buttons.

---

## 6. Operational follow-ups (owner actions)

- Enable **leaked-password protection** in Supabase Auth settings (flagged by the advisor).
- Add the repo secrets `E2E_EMAIL`/`E2E_PASSWORD` (dedicated QA learner) to turn on the CI E2E job.
- Add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` to get signed AAB/APK builds for the Play Store. Keep the keystore backed up offline, because losing it means you can never update the Play listing.
- iOS IPA, Windows MSI and macOS DMG are not in Phase 1. The PWA installs on all of them today. Native wrappers for them are planned for Phase 5 (Capacitor iOS needs a macOS runner and an Apple Developer account).
