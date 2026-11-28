# dibashala: free English practice, earned Premium and SSC 2027 readiness

Status: implemented on branch `feat/dibashala-english-tokens-ssc2027` (29 Nov 2026). Proof is in Section 7.

## 1. What the evidence says

| Fact | Number | Source |
|---|---|---|
| Bangladesh English proficiency (EF EPI 2025) | 506, rank 62, "moderate" band | [EF EPI 2025 report](https://www.ef.com/assetscdn/WIBIwq6RdJvcD9bc8RMd/cefcom-epi-site/reports/2025/ef-epi-2025-english.pdf) |
| Skill breakdown | Reading 529 · Writing 559 · Speaking 526 · **Listening 472 (weakest)** | same report |
| Latest fact sheet | 503 | [EF EPI Bangladesh](https://www.ef.edu/epi/regions/asia/bangladesh/) |
| SSC 2027 written exams | 14 Mar to 15 Apr 2027 · English 1st paper 18 Mar · English 2nd paper 21 Mar | [The Daily Star](https://www.thedailystar.net/news/education/news/ssc-2027-exam-routine-published-tests-begin-march-14-4255751), [TBS](https://www.tbsnews.net/bangladesh/education/ssc-exams-2027-begin-14-march-written-tests-end-15-april-practical-22-april) |
| SSC 2027 syllabus | **Full syllabus** (no short syllabus) | [teachers.gov.bd](https://www.teachers.gov.bd/blog/details/821329) |
| English 1st paper | Reading 70 + Writing 30 (story completion 15, dialogue 15) | [EngNook marks distribution](https://engnook.com/ssc-2027-english-marks-distribution-1st-2nd-paper/) |
| English 2nd paper | Grammar 60 + Writing 40 (paragraph 10, letter/e-mail 10, composition 20) | [Rajshahi Board PDF](https://file-rajshahi.portal.gov.bd/uploads/d041f3af-e26a-44b2-bd6a-ec4f3ebb0a4f/677/e03/2b1/677e032b106b4097441001.pdf) |
| Google Search grounding cost | 5,000 grounded prompts/month free on Gemini 3 models, then $14 per 1,000 | [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| On-device Web Speech recognition | `processLocally` needs a downloaded language pack and is not supported on Android | [MDN processLocally](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally), [MDN compat data](https://github.com/mdn/browser-compat-data/pull/27901) |

## 2. Challenging the brief

1. **There is no "IELTS" feature to rename.** It does not exist in `main`, in any branch or in the live database. The module was therefore built new, named **dibashala**. Note that the product brand is spelled **DIBASALA**, while the module is spelled **dibashala**. Pick one spelling before the Play Store listing.
2. **IELTS is the wrong target for this audience.** It costs around Tk 25,000 and few rural SSC candidates will sit it. What they do sit is SSC English: 200 marks of reading, writing and grammar, with **no speaking or listening test**. Speaking practice is therefore framed as a long-term life skill and linked to the *Writing dialogue* item (15 marks). Grammar drills and the SSC planner target the marks directly.
3. **The weakest skill is listening, not speaking** (472 vs 526). School never trains it because SSC never tests it. The Listen tab uses the phone's own text-to-speech, so it is free, needs no data and works offline.
4. **"Real-time voice like the paid apps" is the expensive path.** Streaming audio models cost about 10–50× more per minute than text and need a stable 4G connection. dibashala is turn-based instead: speech-to-text and text-to-speech run on the device, and only about 1 KB of text per turn goes to the server. That makes it usable on 2G/3G and affordable at scale. The trade-off is latency: 1–3 s per turn rather than a fluid duplex conversation.
5. **"100% free" is not the same as "zero cost".** Gemini calls and Google Search grounding are paid beyond the free quotas. Nothing is sold to learners. Instead, the system enforces **hard global daily caps** (`ai_limits`), so the bill can never run away. When a cap is hit, learners see "today's free capacity is used up", not a paywall. Long-term funding options are listed in Section 6.
6. **Tokens can be farmed.** That is why tokens are minted only from server-awarded XP, with a cap of 30 per day. The ledger is write-protected, and research spending is atomic with automatic refunds. Speaking XP needs at least 4 persisted learner turns (learners cannot insert messages) and is limited to 3 rewarded sessions per day. Multi-account farming is blunted by the global research cap (150/day) and by email confirmation.
7. **The "Perplexity-like" agent is a reward, not a core learning tool.** Deep research helps with projects and curiosity, but it does not raise SSC marks. It is gated behind tokens, so it rewards practice instead of replacing it.
8. **AI-written questions need a teacher.** The 36 grammar MCQs are original and were checked, but `teacher_reviewed = false` until a subject teacher signs them off.

## 3. Architecture

```
Device (PWA / Capacitor Android)                       Supabase (Postgres 17 + Edge)
─────────────────────────────────                      ───────────────────────────────
Speak  : STT (Android SpeechRecognizer | Web Speech)   dibashala-ai  (verify_jwt)
         → text ─────────────────────────────────────▶   mode=speaking → consume_ai_budget('speaking')
         ◀── reply + correction(JSON schema) ─────────     Gemini (responseSchema) → append_ai_exchange_v2
         TTS on device (speechSynthesis)                 mode=ask      → consume_ai_budget('ask') → Gemini
Ask    : Bangla explanations                             mode=research → begin_research (tokens + budget, atomic)
Listen : TTS + word alignment (offline, no server)                        → Gemini + google_search grounding
SSC    : countdown/plan (offline, cached timetable)                       → finish_research (store | refund)
Premium: my_token_wallet, research history (RLS)       xp_events ──trigger──▶ token_ledger (+1 per 5 XP, ≤30/day)
                                                       complete_speaking_session → award_xp(10) → tokens
```

Security properties are proven by `supabase/tests/dibashala_tokens_research.sql`:

- Learners can only read their own ledger, research requests and buckets.
- Learners cannot insert, update or delete any of them.
- `finish_research`, `append_ai_exchange_v2` and the internal budget functions run as service role only.
- Answer keys never appear in bundles.

## 4. Free-capacity and cost model

| Bucket | Per learner/day | Global/day | Model calls | Notes |
|---|---|---|---|---|
| speaking | 80 turns | 20,000 | Flash-class, about 600 tokens per turn | text only |
| ask | 40 | 10,000 | Flash-class, about 1,200 tokens | |
| research | 5 (and token-gated) | **150** | Flash + Google Search | 150 × 30 = 4,500/month, under the 5,000 free grounded prompts |

Limits are rows in `ai_limits`. An operator can raise them with one `update` and no deploy. If a request is refused, nothing is counted, because the transaction rolls back.

## 5. SSC 2027 features

- **2027 syllabus map:** every subject's chapters copied to `syllabus_year = 2027`, all examinable. The English 1st and 2nd paper items are listed with their marks, and each paper totals 100 (asserted in SQL).
- **Official timetable:** `exam_schedule`, readable by the public and cached offline, with a built-in fallback.
- **Planner:** the countdown uses Asia/Dhaka calendar days. Phases are foundation (more than 90 days left), practice, then revision (30 days or fewer). "Today's focus" uses smooth weighted round-robin, so items with more marks come up proportionally more often. The planner is deterministic and works offline.
- **Course `dibashala-ssc-english-2nd`:** 6 lessons covering right form of verbs, tag questions, prepositions, connectors, changing sentences and suffix/prefix, with 36 MCQs. It reuses offline bundles, server grading and spaced review cards.

## 6. Long-term roadmap and funding (owner decisions)

1. Write lessons for the remaining 2nd-paper items: gap filling with clues, substitution table, punctuation, paragraph, letter and composition. Also write 1st-paper reading strategies and model tests.
2. Have teachers review all MCQs, then set `teacher_reviewed = true`.
3. Add pronunciation feedback per phoneme, using an on-device model (for example Whisper-tiny or Vosk) for phones that support it. This would remove the network dependency for speech-to-text.
4. Funding: apply for Google for Nonprofits / Google.org credits, a2i (Aspire to Innovate), UNICEF/BRAC EdTech partnerships, and telco zero-rating. The caps in `ai_limits` scale linearly with any credits obtained.
5. Retire the unused paid-billing code. Plans are deactivated by this migration; close PR #12 (SSLCOMMERZ) and remove the `billing` and `premium-code` edge functions once confirmed.

## 7. Proof

See the PR description for the outputs from the live run.
