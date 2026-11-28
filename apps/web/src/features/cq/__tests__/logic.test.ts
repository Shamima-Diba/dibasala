import { describe, expect, it } from 'vitest'
import { AI_LIMIT, ANSWER_LIMIT, buildMarkingPrompt, fmtMarks, groupBank, partScore, questionScore, type CqPart, type CreativeQuestion } from '../logic'

const part = (label: CqPart['label'], marks: number, n: number): CqPart => ({ label, marks, prompt_bn: 'প্রশ্ন', points_bn: Array.from({ length: n }, (_, i) => `পয়েন্ট ${i}`) })

describe('partScore', () => {
  it('awards proportionally, rounded down to half marks', () => {
    expect(partScore(part('গ', 3, 3), 0)).toBe(0)
    expect(partScore(part('গ', 3, 3), 1)).toBe(1)
    expect(partScore(part('গ', 3, 3), 3)).toBe(3)
    expect(partScore(part('ঘ', 4, 3), 1)).toBe(1)      // 1.33 → 1
    expect(partScore(part('ঘ', 4, 3), 2)).toBe(2.5)    // 2.67 → 2.5
    expect(partScore(part('খ', 2, 2), 1)).toBe(1)
    expect(partScore(part('ক', 1, 1), 1)).toBe(1)      // knowledge: all or nothing
  })
  it('clamps bad input', () => {
    expect(partScore(part('গ', 3, 3), 9)).toBe(3)
    expect(partScore(part('গ', 3, 3), -2)).toBe(0)
    expect(partScore(part('গ', 3, 0), 1)).toBe(0)
  })
})

describe('questionScore', () => {
  it('sums parts; missing parts count as 0', () => {
    const q = { parts: [part('ক', 1, 1), part('খ', 2, 2), part('গ', 3, 3), part('ঘ', 4, 4)] }
    expect(questionScore(q, {})).toEqual({ got: 0, max: 10 })
    expect(questionScore(q, { 'ক': 1, 'খ': 2, 'গ': 3, 'ঘ': 4 })).toEqual({ got: 10, max: 10 })
    expect(questionScore(q, { 'গ': 2, 'ঘ': 1 })).toEqual({ got: 3, max: 10 })
  })
})

describe('fmtMarks', () => {
  it('uses Bangla digits in bn', () => {
    expect(fmtMarks(2.5, true)).toBe('২.৫')
    expect(fmtMarks(10, true)).toBe('১০')
    expect(fmtMarks(2.5, false)).toBe('2.5')
  })
})

describe('buildMarkingPrompt', () => {
  it('always fits the ai-tutor limit and keeps the learner answer', () => {
    const huge = 'উ'.repeat(5000)
    const p = buildMarkingPrompt({ stem_bn: 'স'.repeat(3000) }, { ...part('ঘ', 4, 4), points_bn: ['প'.repeat(300), 'প'.repeat(300), 'প'.repeat(300), 'প'.repeat(300)] }, huge)
    expect(p.length).toBeLessThanOrEqual(AI_LIMIT)
    expect(p).toContain('উ'.repeat(200))
  })
  it('includes marks, part label and points for a normal question', () => {
    const p = buildMarkingPrompt({ stem_bn: 'একটি গাড়ি স্থির অবস্থা থেকে যাত্রা শুরু করে।' }, part('গ', 3, 3), '  a = 2  ')
    expect(p.length).toBeLessThanOrEqual(AI_LIMIT)
    expect(p).toContain('নম্বর: x/3')
    expect(p).toContain('(গ) প্রশ্ন')
    expect(p).toContain('পয়েন্ট 2')
    expect(p).toContain('"""a = 2"""')
  })
  it('truncates the answer at ANSWER_LIMIT', () => {
    const p = buildMarkingPrompt({ stem_bn: 'ছোট উদ্দীপক যথেষ্ট লম্বা' }, part('খ', 2, 2), 'ক'.repeat(ANSWER_LIMIT + 50))
    expect(p).toContain('ক'.repeat(ANSWER_LIMIT) + '"""')
  })
})

describe('groupBank', () => {
  it('groups by subject then chapter, ordered', () => {
    const mk = (s: string, c: number, o: number): CreativeQuestion => ({ id: `${s}${c}${o}`, slug: `${s}-${c}-${o}`, subject_code: s, chapter_no: c, syllabus_year: 2027, stem_bn: '', parts: [], source_note: null, sort_order: o })
    const g = groupBank([mk('ssc_physics', 2, 2), mk('ssc_math', 3, 1), mk('ssc_physics', 2, 1), mk('ssc_physics', 1, 1)])
    expect([...g.keys()]).toEqual(['ssc_math', 'ssc_physics'])
    expect([...g.get('ssc_physics')!.keys()]).toEqual([1, 2])
    expect(g.get('ssc_physics')!.get(2)!.map(q => q.sort_order)).toEqual([1, 2])
  })
})
