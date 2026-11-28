# Curriculum & learner-needs gap analysis (29 Nov 2026)

Method: walked every screen as an SSC 2027 candidate on a 360×800 phone, compared what the app trains
against how the exam is actually marked, and checked whether each "integration" (Wikipedia, PhET, AI tutor,
lessons) leads to an action or just a link.

## How SSC is marked vs. what the app trained

| Exam component | Weight | Before this release | Now |
|---|---|---|---|
| Creative questions (CQ) — stimulus + ক/খ/গ/ঘ = 1/2/3/4 marks | **70 of 100** (no-practical subjects) or **50 of 100** (with practical) ([Shikkha Web](https://www.shikkhaweb.com/en/ssc/mark-distribution), [Udvash SSC 27 plan](https://udvash.com/media/Files/PDF/SSC27PEPMD.pdf)) | **Not practised at all** — only MCQ quizzes | `features/cq/`: write the answer on paper (or type it), reveal board-style marking points per part, tick what you covered → partial marks floored to 0.5 like examiners; best score per question kept offline. Optional AI marking for typed answers (≤900 chars, prompt-injection-guarded). |
| MCQ | 30 or 25 marks | Quiz + spaced repetition | unchanged (works offline; server-graded) |
| Practical | 25 marks (science) | — | out of scope (needs a lab); PhET simulations are linked per chapter and labelled as data-heavy |
| English 1st/2nd paper (no CQ) | 200 | dibashala speak/ask/listen | unchanged; tab bar now labels it **ইংরেজি** so students find it |

Exam window: theory from **14 March 2027** ([TBS News](https://www.tbsnews.net/bangladesh/education/ssc-exams-2027-begin-14-march-written-tests-end-15-april-practical-22-april)); the home countdown uses this date.

## Gaps found and what was done

| # | Gap | Impact on a learner | Fix (file) |
|---|---|---|---|
| 1 | No CQ practice although CQ is 50–70% of marks | Trains the wrong skill | CQ module + 8 seed questions across Physics ch. 1–4, Chemistry ch. 6, Math ch. 3 & 12, all teacher-editable (`supabase/migrations/20261130090000_store_ready_account_rights_cq.sql`) |
| 2 | Wikipedia/PhET links were plain links on the desktop site | Heavy pages on 2G, no follow-up | `components/CurriculumMap.tsx`: links rewritten to `m.wikipedia.org`, each labelled "লেখা · হালকা" or "সিমুলেশন · ভারী (Wi-Fi ভালো)", "দেখেছ ✓" remembered on device |
| 3 | A chapter row was a dead end | Student had to navigate elsewhere to act | Chapter expands into actions: **পাঠ পড়ো** (linked lesson), **বাংলায় বুঝিয়ে দাও** (AI tutor pre-filled with the chapter + typical SSC question types), **সৃজনশীল অনুশীলন** (opens CQ filtered to that chapter) |
| 4 | Raw technical errors (`PGRST…`, `Failed to fetch`) could reach the screen | Confusing, looks broken | `lib/i18n.ts` `friendlyError()` maps every Supabase/network/quota/auth error to a Bangla sentence; all screens use it; e2e audit fails on any raw error text |
| 5 | "Loading…" text with layout jump | Feels slow on 3G | `components/Skeleton.tsx` used for every async view |
| 6 | Western digits inside Bangla text | Reads as unpolished; mixes scripts | `bnDigits()/num()` everywhere; e2e audit fails on any ASCII digit in Bangla UI |
| 7 | No account rights (export / delete) | Store rejection (Play & Apple), PDPO non-compliance | Profile → export JSON, delete AI history, delete account (re-auth + typed DELETE); legal pages in both languages |
| 8 | Teacher review needed 3+ taps and had no undo | Slow, error-prone moderation | One-tap approve, reason chips for reject, 5-second undo before anything is sent |
| 9 | Side-drawer navigation on phones | Core features hidden behind ☰ | Bottom tab bar: হোম · সিলেবাস · ইংরেজি · অনুশীলন · প্রোফাইল |

## Known remaining gaps (not done; honest list)

- **CQ bank size:** 8 seed questions is a pilot, not coverage. The autopilot drafts MCQs only; drafting CQs through the same teacher-review pipeline is the next step.
- **Subjects:** Biology, Higher Math, ICT, Bangla and BGS have syllabus maps but no CQ items yet.
- **Practical exam:** no lab-viva practice.
- **AI marking** is an estimate; the UI says so and never replaces the self-marking points.
