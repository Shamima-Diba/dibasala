# Store listing & compliance pack — DIBASALA 1.0.0

Everything a reviewer at Google Play or the App Store asks for, in one place. Every claim below
matches the code on `main`; file references are given so it can be re-verified before each release.

## Required URLs (public, no sign-in, no JavaScript needed)

| Purpose | URL | Source |
|---|---|---|
| Privacy policy (Play Console → App content → Privacy policy; App Store Connect → App Privacy) | https://dibasala.vercel.app/privacy | `apps/web/src/features/legal/content.ts` → static HTML generated at build time by `legalPages()` in `apps/web/vite.config.ts` |
| Account & data deletion (Play Console → Data safety → "Delete account URL") | https://dibasala.vercel.app/delete-account | same |
| Terms & conditions | https://dibasala.vercel.app/terms | same |
| AI disclaimer | https://dibasala.vercel.app/ai-disclaimer | same |
| Offline-use notice | https://dibasala.vercel.app/offline | same |
| About / support | https://dibasala.vercel.app/about | same |
| Support e-mail | dibashamima2008@gmail.com (**owner consent required before publishing**) | `CONTACT_EMAIL` in `content.ts` |

All pages are bilingual (বাংলা first, English below), served as plain HTML (readable by store crawlers and on 2G),
and excluded from the service-worker SPA fallback so they always return HTTP 200 with their own content.

## Account deletion — how we meet both stores

- **In-app (Apple 5.1.1(v) requires deletion to be initiated inside the app):** Profile → "অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলো / Delete account permanently" → re-enter password → type `DELETE` → confirm. The server RPC `public.delete_my_account('DELETE')` refuses unless the session was authenticated in the last 15 minutes (JWT `amr` timestamp), then deletes the `auth.users` row; every learner table cascades. The device's local data (IndexedDB, caches, `dibasala*`/`sb-*` keys) is wiped too.
- **Web (Google Play requires a link that works without reinstalling the app):** https://dibasala.vercel.app/delete-account explains the same steps in any browser, plus an e-mail route for users who cannot sign in.
- **Partial deletion:** Profile → "AI চ্যাটের ইতিহাস মুছে ফেলো" deletes only AI conversations (`public.delete_my_ai_history()`).
- **Export (Bangladesh PDPO portability right):** Profile → "আমার সব ডেটা ডাউনলোড" → JSON file from `public.export_my_data()`.
- **Retention:** live database immediately; Supabase point-in-time backups roll off within 30 days (stated in the policy).

References: [Google Play — Understanding account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en),
[Google Play — Data safety section](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en),
[App Store account-deletion requirement summary](https://www.appsubmitter.io/app-rejection-guides/google-play-account-deletion-requirement/),
[Bangladesh Personal Data Protection Ordinance 2025 — key takeaways](https://www.thedailystar.net/tech-startup/news/bangladeshs-personal-data-protection-ordinance-2025-key-takeaways-4015401),
[Bangladesh Laws portal](http://bdlaws.minlaw.gov.bd/act-1574.html).

## Google Play — Data safety form (answers)

| Question | Answer |
|---|---|
| Does the app collect or share any required user data types? | **Yes (collects)**. |
| Is all user data encrypted in transit? | **Yes** (HTTPS only; HSTS by Vercel and Supabase). |
| Do you provide a way for users to request deletion? | **Yes** — in-app and https://dibasala.vercel.app/delete-account |
| Data **shared** with third parties | **None.** Supabase (database/auth), Vercel (hosting) and Google Gemini API (AI answers) act as *service providers* processing on our behalf, which Play does not count as sharing. |
| Personal info → **Email address** | Collected · Required for an account · Purpose: Account management, App functionality · Not optional if signing in (the app works without an account). |
| Personal info → **Name** | Collected · Optional · App functionality (shown on profile). |
| App activity → **Other user-generated content** (AI tutor questions, English practice text, CQ answers sent for AI marking) | Collected · Optional · App functionality. Processed by Google Gemini to produce an answer; name/e-mail are not sent. |
| App activity → **In-app actions / other actions** (lessons completed, quiz & mock answers, XP, streak, tokens) | Collected · App functionality (progress sync, spaced repetition). |
| Audio | **Not collected.** Speaking practice uses the phone's own speech-recognition service; the app only receives the transcribed text. |
| Location, contacts, photos, device or other IDs, financial info, health, messages, files | **Not collected.** |
| Analytics / crash reporting / advertising SDKs | **None** in the app. |

Target audience & content: **13+** (stated in Terms and Privacy; under-18 users are asked to have a guardian's knowledge). Not in the Designed-for-Families program. Category: **Education**. Ads: **No**. In-app purchases: **No** (Premium is earned with XP tokens, never money).

## Apple App Store — App Privacy labels

- **Data Used to Track You:** None. No ATT prompt needed.
- **Data Linked to You:**
  - Contact Info → Email Address — App Functionality
  - Identifiers → User ID — App Functionality
  - User Content → Other User Content (AI questions/answers) — App Functionality
  - Other Data → learning progress, quiz results — App Functionality
- **Data Not Linked to You:** None.
- **Sign in with Apple:** not required (e-mail/password only, no third-party social login — guideline 4.8).
- **Account deletion in app:** yes (see above) — guideline 5.1.1(v).

## Listing copy

### বাংলা

**অ্যাপের নাম:** DIBASALA — SSC প্রস্তুতি ও ইংরেজি
**সংক্ষিপ্ত বিবরণ (≤৮০ অক্ষর):** নেট ছাড়াই SSC ২০২৭ প্রস্তুতি, সৃজনশীল অনুশীলন ও AI দিয়ে ইংরেজি শেখা — ফ্রি

**পূর্ণ বিবরণ:**

DIBASALA বাংলাদেশের শিক্ষার্থীদের জন্য সম্পূর্ণ বিনামূল্যের পড়াশোনার অ্যাপ। কোনো বিজ্ঞাপন নেই, কোনো লুকানো খরচ নেই।

• SSC ২০২৭ পূর্ণ সিলেবাস — NCTB অধ্যায়ভিত্তিক ম্যাপ, প্রতিটি অধ্যায় থেকে এক ট্যাপে পাঠ, AI ব্যাখ্যা ও অনুশীলন
• সৃজনশীল প্রশ্ন (ক-খ-গ-ঘ) — খাতায় লেখো, তারপর বোর্ডের মতো পয়েন্ট মিলিয়ে নিজেই নম্বর দাও
• MCQ কুইজ ও স্মার্ট রিভিশন — ভুল প্রশ্ন ঠিক সময়ে ফিরে আসে (১, ৩, ৭, ১৬, ৩৫ দিন পর)
• অফলাইন — কোর্স ডাউনলোড করে নেট ছাড়াই পড়ো ও কুইজ দাও; নেট ফিরলে সব নিজে সিঙ্ক হয়
• ইংরেজি বলা — AI-এর সাথে ১০টি বাস্তব পরিস্থিতিতে কথা বলো, প্রতিটি ভুলের বাংলা ব্যাখ্যা পাও
• AI টিউটর — বাংলায় ধাপে ধাপে উত্তর, দিনে ১০টি প্রশ্ন ফ্রি
• বিশ্ববিদ্যালয় ভর্তি — ঢাবি, মেডিকেল, বুয়েট, গুচ্ছের নিয়ম, জিপিএ যাচাই আর সময় ধরা মক টেস্ট
• বিনামূল্যে গবেষণা — ওপেন-অ্যাক্সেস পেপার খোঁজো, বাংলায় সারাংশ ও রেফারেন্স
• শিক্ষক যাচাই — AI-এর বানানো প্রশ্ন শিক্ষক অনুমোদন না দিলে শিক্ষার্থী দেখে না

তোমার তথ্য তোমার: প্রোফাইল থেকে যেকোনো সময় সব ডেটা ডাউনলোড বা অ্যাকাউন্ট মুছে ফেলতে পারো।
গোপনীয়তা নীতি: https://dibasala.vercel.app/privacy

### English

**App name:** DIBASALA — SSC Prep & English
**Short description (≤80 chars):** Free offline SSC 2027 prep, creative-question practice and AI English tutor

**Full description:**

DIBASALA is a completely free study app for Bangladeshi students. No ads, no hidden costs.

• Full SSC 2027 syllabus — NCTB chapter map; every chapter opens a lesson, an AI explanation or practice in one tap
• Creative questions (ক–ঘ) — write on paper, then self-mark against board-style marking points
• MCQ quizzes and smart revision — missed questions return after 1, 3, 7, 16 and 35 days
• Offline-first — download courses, study and take quizzes without internet; everything syncs when you're back online
• Speak English — talk with an AI in 10 real-life scenarios and get every correction explained in Bangla
• AI tutor — step-by-step answers in Bangla, 10 free questions a day
• University admission — DU, medical, BUET and cluster rules, GPA eligibility check and timed mock tests
• Free research — search open-access papers and get Bangla summaries and references
• Teacher-checked — AI-drafted questions reach students only after a teacher approves them

Your data is yours: download everything or delete your account any time from Profile.
Privacy policy: https://dibasala.vercel.app/privacy

## Screenshots

Phone screenshots (360×800 CSS px @2x = 720×1600, Play's 9:20 phone ratio) are produced by
`apps/web/e2e/mobile-audit.spec.ts` into `docs/proof/mobile-360/`. Re-run before each release:

```bash
cd apps/web
E2E_BASE_URL=https://dibasala.vercel.app npx playwright test e2e/mobile-audit.spec.ts
```

## Pre-submission checklist

- [ ] Owner has approved publishing the support e-mail.
- [ ] `/privacy`, `/terms`, `/delete-account` return 200 on production (checked by the audit spec).
- [ ] In-app deletion verified end-to-end on production with a throw-away account (audit spec, signed-in part).
- [ ] Android: the `android.yml` workflow generates the project with `cap add android` and sets `versionCode` from the run number automatically; confirm the signed AAB artifact before uploading.
- [ ] Data safety and App Privacy answers re-checked against this file if any SDK is added.
