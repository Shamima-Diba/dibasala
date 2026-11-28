/**
 * SSC 2027 preparation planner (pure, offline).
 *
 * - Countdown in Asia/Dhaka calendar days (the exam day itself is day 0), so a
 *   learner at 11 pm in Dhaka never sees an off-by-one from UTC.
 * - "Today's focus" uses smooth weighted round-robin over the marks blueprint:
 *   over one cycle every item appears in proportion to its marks (a 15-mark
 *   item three times as often as a 5-mark item), deterministically, so the
 *   plan is the same on every device and works offline.
 * - Phase by days left: foundation → practice → revision/model tests.
 */

export type ExamPaper = { paper_code: string; title_bn: string; title_en: string; subject_code: string | null; exam_date: string }
export type BlueprintItem = { id: string; title_bn: string; title_en: string; marks: number; paper: 1 | 2 }
export type Phase = 'foundation' | 'practice' | 'revision' | 'exam' | 'done'

/** Official SSC 2027 timetable (Inter-Education Boards, published 24 Aug 2026). Offline fallback for exam_schedule. */
export const SSC_2027_SCHEDULE: ExamPaper[] = [
  { paper_code: '101', title_bn: 'বাংলা ১ম পত্র', title_en: 'Bangla 1st Paper', subject_code: null, exam_date: '2027-03-14' },
  { paper_code: '102', title_bn: 'বাংলা ২য় পত্র', title_en: 'Bangla 2nd Paper', subject_code: null, exam_date: '2027-03-16' },
  { paper_code: '107', title_bn: 'ইংরেজি ১ম পত্র', title_en: 'English 1st Paper', subject_code: 'ssc_english_1', exam_date: '2027-03-18' },
  { paper_code: '108', title_bn: 'ইংরেজি ২য় পত্র', title_en: 'English 2nd Paper', subject_code: 'ssc_english_2', exam_date: '2027-03-21' },
  { paper_code: '154', title_bn: 'তথ্য ও যোগাযোগ প্রযুক্তি', title_en: 'ICT', subject_code: 'ssc_ict', exam_date: '2027-03-22' },
  { paper_code: '109', title_bn: 'গণিত', title_en: 'Mathematics', subject_code: 'ssc_math', exam_date: '2027-03-25' },
  { paper_code: '150', title_bn: 'বাংলাদেশ ও বিশ্বপরিচয়', title_en: 'Bangladesh & Global Studies', subject_code: 'ssc_bgs', exam_date: '2027-03-28' },
  { paper_code: '136', title_bn: 'পদার্থবিজ্ঞান', title_en: 'Physics', subject_code: 'ssc_physics', exam_date: '2027-03-30' },
  { paper_code: '137', title_bn: 'রসায়ন', title_en: 'Chemistry', subject_code: 'ssc_chemistry', exam_date: '2027-04-04' },
  { paper_code: '126', title_bn: 'উচ্চতর গণিত', title_en: 'Higher Mathematics', subject_code: 'ssc_higher_math', exam_date: '2027-04-11' },
  { paper_code: '138', title_bn: 'জীববিজ্ঞান', title_en: 'Biology', subject_code: 'ssc_biology', exam_date: '2027-04-13' },
  { paper_code: '111/112/113/114', title_bn: 'ধর্ম ও নৈতিক শিক্ষা', title_en: 'Religion & Moral Education', subject_code: null, exam_date: '2027-04-15' },
]

/** Calendar date (YYYY-MM-DD) in Asia/Dhaka (UTC+6, no DST). */
export function dhakaDate(now: Date): string {
  return new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10)
}

/** Whole Dhaka calendar days from `now` until `isoDate` (negative once past). */
export function daysUntil(isoDate: string, now: Date): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new Error(`invalid date: ${isoDate}`)
  const today = Date.parse(dhakaDate(now) + 'T00:00:00Z')
  const target = Date.parse(isoDate + 'T00:00:00Z')
  return Math.round((target - today) / 86_400_000)
}

/** Next paper on or after today (Dhaka), or null when the exam season is over. */
export function nextPaper(schedule: ExamPaper[], now: Date): ExamPaper | null {
  const sorted = [...schedule].sort((a, b) => a.exam_date.localeCompare(b.exam_date))
  return sorted.find(p => daysUntil(p.exam_date, now) >= 0) ?? null
}

export function phaseFor(daysLeft: number, examOver = false): Phase {
  if (examOver) return 'done'
  if (daysLeft <= 0) return 'exam'
  if (daysLeft <= 30) return 'revision'
  if (daysLeft <= 90) return 'practice'
  return 'foundation'
}

/**
 * Smooth weighted round-robin (as used by nginx). Returns one full cycle
 * whose length is sum(weights)/gcd. Items with marks <= 0 are skipped.
 */
export function weightedCycle<T extends { marks: number }>(items: T[]): T[] {
  const live = items.filter(i => Number.isFinite(i.marks) && i.marks > 0)
  if (!live.length) return []
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const g = live.reduce((acc, i) => gcd(acc, Math.round(i.marks)), Math.round(live[0].marks))
  const weights = live.map(i => Math.round(i.marks) / g)
  const total = weights.reduce((a, b) => a + b, 0)
  const current = new Array<number>(live.length).fill(0)
  const out: T[] = []
  for (let step = 0; step < total; step++) {
    let best = 0
    for (let k = 0; k < live.length; k++) {
      current[k] += weights[k]
      if (current[k] > current[best]) best = k
    }
    current[best] -= total
    out.push(live[best])
  }
  return out
}

/** Deterministic focus items for a given Dhaka day (two per day: one per paper when possible). */
export function todaysFocus(items: BlueprintItem[], now: Date, perDay = 2): BlueprintItem[] {
  const cycle = weightedCycle(items)
  if (!cycle.length) return []
  const dayIndex = Math.floor(Date.parse(dhakaDate(now) + 'T00:00:00Z') / 86_400_000)
  const picked: BlueprintItem[] = []
  for (let k = 0; picked.length < Math.min(perDay, items.length) && k < cycle.length; k++) {
    const item = cycle[(dayIndex * perDay + k) % cycle.length]
    if (!picked.some(p => p.id === item.id)) picked.push(item)
  }
  return picked
}

/** Bangla digits for display. */
export function bnDigits(n: number | string): string {
  return String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)])
}
