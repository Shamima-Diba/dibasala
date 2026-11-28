/**
 * Pure admission-prep helpers (unit-tested). All GPA arithmetic is done in
 * integer hundredths so 4.17 + 3.83 is exactly 8.00, never 7.999999.
 */

export type GpaRule = { combined_min: number | null; each_min: number | null; note_bn: string }
export type Eligibility =
  | { status: 'eligible'; combined: number }
  | { status: 'not_eligible'; combined: number; reasons: ('combined' | 'ssc' | 'hsc')[] }
  | { status: 'check_circular' }
  | { status: 'invalid' }

const cents = (x: number) => Math.round(x * 100)

/** A Bangladeshi GPA is 0.00–5.00 with at most two decimals. */
export function parseGpa(raw: string): number | null {
  const t = raw.trim().replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
  if (!/^\d(\.\d{1,2})?$/.test(t)) return null
  const v = Number(t)
  return v >= 0 && v <= 5 ? v : null
}

export function checkEligibility(rule: GpaRule, ssc: number | null, hsc: number | null): Eligibility {
  if (ssc === null || hsc === null) return { status: 'invalid' }
  if (rule.combined_min === null && rule.each_min === null) return { status: 'check_circular' }
  const combined = (cents(ssc) + cents(hsc)) / 100
  const reasons: ('combined' | 'ssc' | 'hsc')[] = []
  if (rule.combined_min !== null && cents(ssc) + cents(hsc) < cents(rule.combined_min)) reasons.push('combined')
  if (rule.each_min !== null && cents(ssc) < cents(rule.each_min)) reasons.push('ssc')
  if (rule.each_min !== null && cents(hsc) < cents(rule.each_min)) reasons.push('hsc')
  return reasons.length ? { status: 'not_eligible', combined, reasons } : { status: 'eligible', combined }
}

/** GPA marks added to the merit score, per the 2026-27 circulars. */
export function gpaMarks(examCode: string, ssc: number, hsc: number): { marks: number; outOf: number } | null {
  if (examCode === 'du_science') return { marks: (cents(ssc) * 2 + cents(hsc) * 2) / 100, outOf: 20 }
  if (examCode === 'medical_mbbs') return { marks: (cents(ssc) * 8 + cents(hsc) * 12) / 100, outOf: 100 }
  return null
}

/**
 * Expected marks from guessing one 4-option MCQ after ruling out `eliminated`
 * options, with `negative` marks lost per wrong answer.
 * 0 eliminated at −0.25 → +0.0625 (blind guessing barely helps);
 * 1 eliminated → +0.1667; 2 eliminated → +0.375.
 */
export function guessValue(negative: number, eliminated = 0, options = 4): number {
  const left = options - eliminated
  if (left < 1) throw new Error('nothing left to guess')
  return 1 / left - ((left - 1) / left) * negative
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export type MockResult = { correct: number; wrong: number; skipped: number; score: number; max_score: number }
export const percent = (r: MockResult) => (r.max_score > 0 ? Math.round((1000 * r.score) / r.max_score) / 10 : 0)

/** Answers are kept locally so a dropped connection or reload never loses work. */
export const answersKey = (attemptId: string) => `admission-mock:${attemptId}`

/** Bangla / English labels for admission subjects. */
export const SUBJECT: Record<string, [string, string]> = {
  physics: ['পদার্থবিজ্ঞান', 'Physics'], chemistry: ['রসায়ন', 'Chemistry'], biology: ['জীববিজ্ঞান', 'Biology'],
  math: ['গণিত', 'Mathematics'], english: ['ইংরেজি', 'English'], gk: ['সাধারণ জ্ঞান', 'General knowledge'],
  bangla: ['বাংলা', 'Bangla'], ict: ['আইসিটি', 'ICT'],
}
