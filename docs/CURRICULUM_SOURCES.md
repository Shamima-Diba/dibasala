# Unified curriculum, free research and admission prep — design and sources

Verified on 2026-11-29. Every fact shown to students in the app carries its source URL and a `verified_on` date in the database, so a teacher can re-check it.

## 1. Unified curriculum (NCTB first, global depth on top)

The NCTB chapter is the backbone, because it is what students are examined on. Global material is attached to that chapter and is never offered as a replacement for it.

| Layer | Table / feature | What it gives the student |
|---|---|---|
| NCTB syllabus | `curriculum_chapters` (SSC 2026 short syllabus and SSC 2027 full syllabus) | The exact chapter list for the exam year |
| Global depth | `chapter_global_links`: 119 links (Wikipedia en/bn, PhET simulations) | The same topic explained the way students worldwide learn it, plus interactive labs |
| Mastery | `my_chapter_mastery(year)`, levels 0–4 (started → lessons done → quiz passed → mastered via spaced repetition) | One progress signal per chapter, shown on the syllabus map |
| English | CEFR A1–B1 drills and speaking (dibashala) | Global-standard English levels mapped onto SSC English 1st and 2nd paper |

Why the layers are kept separate: if global content and NCTB content are mixed, students can no longer tell which material is examinable. Global links are labelled as enrichment.

### SSC 2027 syllabus sources

- Udvash SSC 2027 science syllabus (full syllabus): https://udvash-unmesh.com/media/Files/Routine/2027/SSCFRC/A23EVSSCFRC27SyllabusScience.pdf
- SSC 2027 exam routine (starts 14 March 2027): https://www.thedailystar.net/news/education/news/ssc-2027-exam-routine-published-tests-begin-march-14-4255751
- Class 9–10 Physics, 2026 edition, 13 chapters: https://www.7rongs.com/class-9-podartho-book/ · https://www.proshnokori.com/class/9-10-bn/physics · https://www.minibd.com/2025/07/class-9-10-physics-guide-2025-pdf.html
- Chemistry: https://www.7rongs.com/class-9-chemistry-book/
- Other subjects: https://www.onesigmaeducation.com/class-nine-ten/ · https://www.ajkerpora.com/2026/07/ssc-all-math-solution-pdf.html · https://bdacademic.com/prep/ssc/bangladesh-and-global-studies/cq/ · https://www.abswer.com/ssc-class-9-10-higher-math-guide-book/

Open item: Physics 2027 chapter 14 has a `review_note` and is not deleted. The 2026 edition sources list 13 chapters (chapter 13 is "তেজস্ক্রিয়তা ও ইলেকট্রনিক্স"), and nctb.gov.bd returned 502 during verification. A teacher must confirm against the printed 2027 book before the chapter is removed.

## 2. Free research (no paywalls, near-zero cost)

| Source | How it is used | Why |
|---|---|---|
| DOAJ | Searched live from the student's browser (keyless, CORS `*`) | Peer-reviewed open-access journals only |
| Crossref | Fallback, filtered to Creative Commons licences | Wider coverage; the licence filter keeps every result free to read |
| BanglaJOL, CORE, arXiv, Semantic Scholar, Europe PMC, Google Scholar, Banglapedia, Wikipedia (bn), NCTB, Muktopaath, Khan Academy, MIT OCW, OpenStax, PhET | `free_resources` directory, link-checked daily | Curated starting points |

OpenAlex is not called directly. It now requires an API key (https://help.openalex.org/api/authentication/), and Bangladeshi mobile carriers put many users behind one CGNAT IP, so a keyless per-IP budget would run out for everyone at once.

The search runs from each student's own device, so the server has no per-search cost. "Explain in Bangla" uses the existing AI tutor quota. The token-paid deep-research agent stays in Premium.

## 3. University admission prep

Admission rules for the 2026-27 session, stored in `admission_exams`:

| Exam | Date | MCQ | GPA rule | Sources |
|---|---|---|---|---|
| DU Science Unit | 12 Dec 2026, 11:00 | 60 / 45 min, −0.25 | combined ≥ 8.0, each ≥ 3.5; merit = MCQ 60 + written 40 + GPA 20 | https://www.prothomalo.com/education/admission/8dvu6debin · https://en.prothomalo.com/youth/education/yn8t4d7jwg · https://universityadmission.bd/du/ |
| MBBS | 18 Dec 2026 (time not announced) | 100 / 75 min, −0.25, pass 40 | combined ≥ 8.5, each ≥ 4.0; merit = test 100 + SSC×8 + HSC×12 | https://en.prothomalo.com/youth/education/byvxx3687m · https://english.thedailycampus.com/university-admission/4003 |
| BUET | 1 Feb 2027 | written only | subject-wise rules (check the circular) | https://en.prothomalo.com/youth/education/fxxhkdlchm · https://english.thedailycampus.com/university-admission/940 |
| GST A unit | last cycle's rules (new circular not out yet) | 100 / 60 min, 25 per subject | see circular | https://admissioncircular.bd/gst-admission · https://students.bd/en/news/gst-cluster-a-unit-admission-test-marks-distribution-rules |

The MBBS special quota (combined 8.0) shows "check circular", because sources disagree on the minimum Biology grade point (3.0 or 3.5).

Modules:

- **Eligibility calculator:** uses integer arithmetic, so 4.17 + 3.83 is exactly 8.00.
- **Timed mock:** follows the real subject mix and negative marking.
  - Answer keys stay on the server until submission.
  - Answers are saved on the device and the test auto-submits when time runs out.
- **Progress:** best and average per exam, plus accuracy per subject.
- **Guessing strategy:** expected marks from guessing under −0.25 marking.
  - A blind guess is worth +0.0625.
  - Ruling out one option makes it +0.167; ruling out two, +0.375.
- **Teacher review queue:** AI drafts only reach the question bank after a human approves them.

Audience caveat: these tests serve HSC students today. SSC 2027 students will sit admission tests around 2029, by which time the rules will have changed. For them the module is foundation practice.
