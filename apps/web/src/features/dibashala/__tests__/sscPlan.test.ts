import { describe, expect, it } from 'vitest'
import { SSC_2027_SCHEDULE, bnDigits, daysUntil, dhakaDate, nextPaper, phaseFor, todaysFocus, weightedCycle, type BlueprintItem } from '../sscPlan'

describe('Dhaka calendar math', () => {
  it('uses Asia/Dhaka, not UTC (23:30 Dhaka is already the next UTC day boundary-safe)', () => {
    // 2027-03-13 18:30 UTC = 2027-03-14 00:30 Dhaka → exam day itself.
    expect(dhakaDate(new Date('2027-03-13T18:30:00Z'))).toBe('2027-03-14')
    expect(daysUntil('2027-03-14', new Date('2027-03-13T18:30:00Z'))).toBe(0)
    // 2027-03-13 17:59 UTC = 23:59 Dhaka on the 13th → 1 day left.
    expect(daysUntil('2027-03-14', new Date('2027-03-13T17:59:00Z'))).toBe(1)
  })
  it('counts days from 29 Nov 2026 to the first paper', () => {
    expect(daysUntil('2027-03-14', new Date('2026-11-29T06:00:00Z'))).toBe(105)
  })
  it('rejects malformed dates', () => {
    expect(() => daysUntil('14/03/2027', new Date())).toThrow()
  })
})

describe('schedule helpers', () => {
  it('finds the next paper and null after the season', () => {
    expect(nextPaper(SSC_2027_SCHEDULE, new Date('2027-03-19T04:00:00Z'))?.paper_code).toBe('108')
    expect(nextPaper(SSC_2027_SCHEDULE, new Date('2027-03-18T04:00:00Z'))?.paper_code).toBe('107')
    expect(nextPaper(SSC_2027_SCHEDULE, new Date('2027-05-01T00:00:00Z'))).toBeNull()
  })
  it('has English papers on the official dates', () => {
    expect(SSC_2027_SCHEDULE.find(p => p.paper_code === '107')?.exam_date).toBe('2027-03-18')
    expect(SSC_2027_SCHEDULE.find(p => p.paper_code === '108')?.exam_date).toBe('2027-03-21')
  })
  it('phases', () => {
    expect(phaseFor(105)).toBe('foundation')
    expect(phaseFor(90)).toBe('practice')
    expect(phaseFor(30)).toBe('revision')
    expect(phaseFor(0)).toBe('exam')
    expect(phaseFor(-3, true)).toBe('done')
  })
})

describe('weighted focus rotation', () => {
  const items: BlueprintItem[] = [
    { id: 'dialogue', title_bn: '', title_en: '', marks: 15, paper: 1 },
    { id: 'tag', title_bn: '', title_en: '', marks: 5, paper: 2 },
    { id: 'composition', title_bn: '', title_en: '', marks: 20, paper: 2 },
    { id: 'zero', title_bn: '', title_en: '', marks: 0, paper: 2 },
  ]
  it('appears in proportion to marks over one cycle and skips 0-mark items', () => {
    const cycle = weightedCycle(items)
    expect(cycle).toHaveLength(8) // (15+5+20)/gcd 5
    const count = (id: string) => cycle.filter(i => i.id === id).length
    expect([count('dialogue'), count('tag'), count('composition'), count('zero')]).toEqual([3, 1, 4, 0])
  })
  it('spreads heavy items instead of clustering them', () => {
    const ids = weightedCycle(items).map(i => i.id)
    for (let k = 1; k < ids.length; k++) {
      if (ids[k] === 'tag') expect(ids[k - 1]).not.toBe('tag')
    }
    expect(ids.slice(0, 3)).not.toEqual(['composition', 'composition', 'composition'])
  })
  it('is deterministic per Dhaka day and returns distinct items', () => {
    const d = new Date('2026-12-01T10:00:00Z')
    expect(todaysFocus(items, d)).toEqual(todaysFocus(items, new Date('2026-12-01T15:00:00Z')))
    const f = todaysFocus(items, d)
    expect(new Set(f.map(i => i.id)).size).toBe(f.length)
    expect(f.length).toBe(2)
  })
  it('handles empty input', () => {
    expect(weightedCycle([])).toEqual([])
    expect(todaysFocus([], new Date())).toEqual([])
  })
})

it('bnDigits', () => {
  expect(bnDigits(2027)).toBe('২০২৭')
})
