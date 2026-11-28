/**
 * Creative-question (সৃজনশীল) practice — pure logic, unit-tested.
 *
 * Self-check: the learner writes the answer on paper (as in the real exam),
 * reveals the marking points and ticks the ones they covered. The estimate
 * mirrors how SSC examiners award partial marks: proportional to the points
 * covered, rounded DOWN to the nearest half mark, with the knowledge part (ক)
 * all-or-nothing when it has a single point.
 *
 * AI feedback: one part at a time, so the request always fits the ai-tutor
 * function's 2000-character limit and costs only one of the 10 daily questions.
 */

export type CqPart = { label: 'ক' | 'খ' | 'গ' | 'ঘ'; marks: number; level_bn?: string; prompt_bn: string; points_bn: string[] }
export type CreativeQuestion = {
  id: string; slug: string; subject_code: string; chapter_no: number; syllabus_year: number
  stem_bn: string; parts: CqPart[]; source_note: string | null; sort_order: number
}

/** Estimated marks for one part from the ticked marking points. */
export function partScore(part: CqPart, ticked: number): number {
  const total = part.points_bn.length
  if (total === 0) return 0
  const t = Math.max(0, Math.min(total, Math.floor(ticked)))
  const raw = (part.marks * t) / total
  return Math.floor(raw * 2) / 2
}

/** Total estimate for a question from per-part tick counts (missing parts = 0). */
export function questionScore(q: Pick<CreativeQuestion, 'parts'>, ticks: Record<string, number>): { got: number; max: number } {
  let got = 0, max = 0
  for (const p of q.parts) { max += p.marks; got += partScore(p, ticks[p.label] ?? 0) }
  return { got, max }
}

/** Format half marks in Bangla: 2.5 → "২.৫", 3 → "৩". */
export function fmtMarks(n: number, bn: boolean): string {
  const s = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return bn ? s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]) : s
}

export const AI_LIMIT = 2000
/** Max characters of the learner's own answer we send (the rest is context). */
export const ANSWER_LIMIT = 900

/**
 * Build the ai-tutor question for marking ONE part. Context is trimmed first
 * (stem, then points) so the learner's answer is never cut below ANSWER_LIMIT
 * and the whole request is always ≤ AI_LIMIT characters.
 */
export function buildMarkingPrompt(q: Pick<CreativeQuestion, 'stem_bn'>, part: CqPart, answer: string): string {
  const ans = answer.trim().slice(0, ANSWER_LIMIT)
  const head = `তুমি একজন SSC সৃজনশীল প্রশ্নের পরীক্ষক। নিচের উত্তরটি ${part.marks} নম্বরের মধ্যে মূল্যায়ন করো। ` +
    `উত্তরের শুরুতে লেখো "নম্বর: x/${part.marks}", তারপর ২–৩টি বুলেটে কী ঠিক আছে, কী বাদ পড়েছে ও কীভাবে পূর্ণ নম্বর পাওয়া যাবে। সংক্ষেপে, বাংলায়।`
  const tail = `\n(${part.label}) প্রশ্ন: ${part.prompt_bn}\nমূল্যায়নের পয়েন্ট: ${part.points_bn.join(' | ')}\nশিক্ষার্থীর উত্তর: """${ans}"""`
  let stem = q.stem_bn
  const fixed = head.length + '\nউদ্দীপক: '.length + tail.length
  if (fixed + stem.length > AI_LIMIT) stem = stem.slice(0, Math.max(0, AI_LIMIT - fixed - 1)) + '…'
  let out = `${head}\nউদ্দীপক: ${stem}${tail}`
  if (out.length > AI_LIMIT) {
    // Extremely long marking points: drop them rather than the learner's answer.
    out = `${head}\nউদ্দীপক: ${stem}\n(${part.label}) প্রশ্ন: ${part.prompt_bn}\nশিক্ষার্থীর উত্তর: """${ans}"""`.slice(0, AI_LIMIT)
  }
  return out
}

/** Group questions by subject → chapter for the picker. */
export function groupBank(bank: CreativeQuestion[]): Map<string, Map<number, CreativeQuestion[]>> {
  const m = new Map<string, Map<number, CreativeQuestion[]>>()
  for (const q of [...bank].sort((a, b) => a.subject_code.localeCompare(b.subject_code) || a.chapter_no - b.chapter_no || a.sort_order - b.sort_order)) {
    if (!m.has(q.subject_code)) m.set(q.subject_code, new Map())
    const ch = m.get(q.subject_code)!
    if (!ch.has(q.chapter_no)) ch.set(q.chapter_no, [])
    ch.get(q.chapter_no)!.push(q)
  }
  return m
}
