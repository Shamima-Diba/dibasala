# DIBASALA — অফলাইন-ফার্স্ট NCTB লার্নিং অ্যাপ

Live: https://dibasala.vercel.app · Plan, architecture & proof: [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md)

ইন্টারনেট না থাকলেও পড়া, কুইজ আর রিভিশন চলবে — নেট ফিরলে সব নিজে থেকেই সিঙ্ক হবে।

## Phase 1 (live)

- কোর্স ডাউনলোড করে অফলাইনে পড়া (IndexedDB bundle, উত্তর-কী ছাড়া)
- অফলাইন কুইজ → outbox → সার্ভারে গ্রেডিং (idempotent, প্রতারণা-রোধী)
- ভুল প্রশ্ন থেকে স্মার্ট রিভিশন (Leitner, ১/৩/৭/১৬/৩৫ দিন)
- NCTB ২০২৬ সিলেবাস ম্যাপ (৮ বিষয়, ৫১ অধ্যায়), XP ও স্ট্রিক
- পাঠ-ভিত্তিক AI টিউটর (বাংলা গার্ডরেইল), PWA ইনস্টল, Android APK/AAB পাইপলাইন

## dibashala — বিনামূল্যে ইংরেজি চর্চা + SSC 2027 (new)

- **Speak:** AI-এর সাথে ইংরেজিতে কথা বলা (১০টি পরিস্থিতি), প্রতিটি উত্তরে বাংলায় সংশোধন। STT/TTS ফোনেই চলে
- **Ask:** ইংরেজি গ্রামার/শব্দ নিয়ে যেকোনো প্রশ্নের তাৎক্ষণিক বাংলা ব্যাখ্যা
- **Listen:** অফলাইন ডিক্টেশন ড্রিল (A1–B1), শব্দ-ভিত্তিক স্কোর
- **SSC 2027:** কাউন্টডাউন, অফিসিয়াল রুটিন, মার্ক-ওয়েটেড আজকের ফোকাস, ইংরেজি ২য় পত্র গ্রামার কোর্স
- **Premium = টাকা নয়, টোকেন:** XP অর্জন করলে টোকেন → Deep Research (সূত্রসহ উত্তর) আনলক

বিস্তারিত পরিকল্পনা, খরচের মডেল ও প্রমাণ: [`docs/DIBASHALA_ENGLISH_PLAN.md`](docs/DIBASHALA_ENGLISH_PLAN.md).
SQL acceptance: `supabase/tests/dibashala_tokens_research.sql` → `ALL DIBASHALA CHECKS PASSED`.

## Unified curriculum, free research, admission prep and autopilot (new)

- **সিলেবাস ম্যাপ:** NCTB অধ্যায়ের সাথে Wikipedia/PhET লিংক এবং অধ্যায়ভিত্তিক দক্ষতা ব্যাজ (০–৪)। SSC ২০২৭ পূর্ণ সিলেবাস
- **গবেষণা:** DOAJ ও Creative Commons Crossref থেকে বিনামূল্যের পেপার খোঁজা (সরাসরি ফোন থেকে, সার্ভার খরচ নেই)। সাথে বাংলায় ব্যাখ্যা, APA রেফারেন্স, ১৭টি ফ্রি প্ল্যাটফর্ম আর গবেষণার নিয়ম
- **ভর্তি প্রস্তুতি:**
  - ঢাবি, মেডিকেল, বুয়েট ও গুচ্ছের উৎসসহ নিয়ম, কাউন্টডাউন ও জিপিএ যোগ্যতা যাচাই
  - সময় ধরা নেগেটিভ-মার্কিং মক টেস্ট, অগ্রগতি ও কৌশল
  - শিক্ষক রিভিউ কিউ
- **Autopilot:**
  - প্রতিদিন AI মডেল বাছাই ও লিংক যাচাই
  - AI প্রশ্নের খসড়া, যা শিক্ষক অনুমোদন ছাড়া প্রকাশ হয় না
  - স্বাস্থ্য পর্যবেক্ষণ ও GitHub issue
  - Dependabot প্যাচ আপডেট

Details: [`docs/CURRICULUM_SOURCES.md`](docs/CURRICULUM_SOURCES.md) · [`docs/AUTOPILOT.md`](docs/AUTOPILOT.md).
SQL acceptance: `supabase/tests/curriculum_admission_autopilot.sql` → `ALL CURRICULUM/ADMISSION/AUTOPILOT TESTS PASSED`.

## Store-ready release 1.0 (new)

- **সৃজনশীল প্রশ্ন (CQ):** ক-খ-গ-ঘ অনুশীলন, বোর্ডের মতো পয়েন্ট মিলিয়ে নিজে নম্বর দেওয়া (SSC-র ৫০–৭০% নম্বর CQ-তে)
- **নতুন মোবাইল UI:** নিচে ট্যাব বার, ৪৪px টাচ টার্গেট, ডার্ক মোড, বাংলা অঙ্ক, লোডিং স্কেলেটন, বন্ধুসুলভ বাংলা ত্রুটি বার্তা
- **প্রোফাইল ও তথ্যের অধিকার:** নাম/শ্রেণি/ভাষা, ডেটা ডাউনলোড (JSON), AI ইতিহাস মোছা, অ্যাপের ভেতর থেকেই অ্যাকাউন্ট মোছা
- **আইনি পাতা (বাংলা + English):** [/privacy](https://dibasala.vercel.app/privacy) · [/terms](https://dibasala.vercel.app/terms) · [/delete-account](https://dibasala.vercel.app/delete-account) · [/ai-disclaimer](https://dibasala.vercel.app/ai-disclaimer) · [/offline](https://dibasala.vercel.app/offline) · [/about](https://dibasala.vercel.app/about)
- **শিক্ষক রিভিউ কিউ:** এক ট্যাপে অনুমোদন/বাতিল, ৫ সেকেন্ডের "ফিরিয়ে নাও"

Docs: [`docs/GAP_ANALYSIS.md`](docs/GAP_ANALYSIS.md) · [`docs/STORE_LISTING.md`](docs/STORE_LISTING.md) · [`docs/TEACHER_ROLE.md`](docs/TEACHER_ROLE.md) · proof screenshots [`docs/proof/mobile-360/`](docs/proof/mobile-360/).
SQL acceptance: `supabase/tests/store_ready_account_rights_cq.sql`.

## Commands (apps/web)

```bash
npm ci
npm test            # Vitest unit tests
npm run build       # tsc + Vite + service worker
E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e   # live offline journey
npx playwright test e2e/mobile-audit.spec.ts       # 360×800 slow-3G audit + screenshots
npm run cap:sync    # build + sync into the Android project (after `npx cap add android`)
```

Database acceptance tests: run `supabase/tests/phase1_offline_srs_rls.sql` (self-asserting, rolls back) — expect `ALL PHASE 1 CHECKS PASSED`.

---

## Earlier starter notes

একটি mobile-first Bangla learning UI + Supabase backend starter। এটি চারটি source repository-এর audit-ভিত্তিক বাছাই করা architecture, UI/UX prototype, starter database schema এবং authenticated Gemini Edge Function এক জায়গায় রাখে। **এটি এখনো production-ready LMS নয়।**

## Folder map

- `apps/web/` — React + TypeScript + Vite responsive Bangla-first learner dashboard; Supabase client and AI helpers; Vercel config (`apps/web/vercel.json`).
- `supabase/migrations/` — learner profile, course, lesson, progress, bookmark, AI daily quota schema with RLS starter policies.
- `supabase/functions/ai-tutor/` — authenticated Gemini Edge Function; request validation, exact-origin allowlist, per-user daily quota, provider timeout and sanitized errors.
- ~~`source-repos/`~~ — the four original snapshots were removed in release 1.0 (they were reference-only and never built); they remain in git history before that commit.
- `docs/FINAL_AUDIT_BN.md` — evidence-based source comparison, SHA evidence, risk decisions, test status.
- `docs/ARCHITECTURE_AND_SECRET_POLICY_BN.md` — Supabase/Vault/Edge Function/Gemini/Gmail credential design.
- `docs/DEPLOYMENT_PLAN_BN.md` — Vercel and Supabase rollout sequence.

## Run frontend

Requirements: Node.js 22+ and npm.

```bash
cd apps/web
cp .env.example .env.local
npm install
npm run dev
```

Set only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` for the browser. Do not put Gemini/Gmail/secret/service-role credentials in frontend variables. The dashboard currently uses illustrative demo content; backend helper functions exist but the screen is not yet wired to live courses/progress/auth.

## Backend local setup

Install the Supabase CLI and Docker, then review the migration before applying it to a **local/development project only**. Configure local Edge Function values in `supabase/functions/.env` (never commit that file): `GEMINI_API_KEY`, `GEMINI_MODEL` (বর্তমানে সমর্থিত model ID), `ALLOWED_ORIGINS`. `SUPABASE_URL` and a publishable/anon key are provided by the local Supabase runtime. Confirm exact env names against your Supabase CLI version.

```bash
supabase start
supabase db reset
supabase functions serve ai-tutor --env-file supabase/functions/.env
```

Do not run these against production. The SQL and function are starters and require local validation and security tests before any remote deployment.

## Audit verdict

`GEMINIJUNIOR99` is a reference candidate for dashboard/progress/offline concepts, `Remixgemini` for PWA ideas, `Junior-Gemini` for broader learning tools, and `GEMINI-JUNIOR` for offline/payment UX reference. Identical hashes show substantial overlap, so wholesale merge is not recommended. See the detailed audit.

## Verification status

Superseded — see the proof section in `docs/MASTER_PLAN.md` for verified build, unit, SQL/RLS and live E2E results.
