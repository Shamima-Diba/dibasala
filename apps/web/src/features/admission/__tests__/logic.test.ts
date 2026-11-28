import { describe, expect, it } from 'vitest'
import { answersKey, checkEligibility, clock, gpaMarks, guessValue, parseGpa, percent } from '../logic'

const DU = { combined_min: 8.0, each_min: 3.5, note_bn: '' }
const MBBS = { combined_min: 8.5, each_min: 4.0, note_bn: '' }
const BUET = { combined_min: null, each_min: null, note_bn: '' }

describe('parseGpa', () => {
  it('accepts 0.00-5.00 with up to two decimals, Bangla digits too', () => {
    expect(parseGpa('5')).toBe(5)
    expect(parseGpa('4.83')).toBe(4.83)
    expect(parseGpa(' ৪.৫০ ')).toBe(4.5)
  })
  it('rejects out-of-range or malformed values', () => {
    for (const bad of ['5.01', '6', '-1', '4.567', 'abc', '', '4,5', '.5']) expect(parseGpa(bad), bad).toBeNull()
  })
})

describe('checkEligibility', () => {
  it('is exact at the boundary (no floating-point drift)', () => {
    expect(checkEligibility(DU, 4.17, 3.83)).toEqual({ status: 'eligible', combined: 8 })
    expect(checkEligibility(MBBS, 4.25, 4.25)).toEqual({ status: 'eligible', combined: 8.5 })
  })
  it('reports every failed condition', () => {
    expect(checkEligibility(DU, 5, 3.49)).toEqual({ status: 'not_eligible', combined: 8.49, reasons: ['hsc'] })
    expect(checkEligibility(MBBS, 3.9, 4.5)).toEqual({ status: 'not_eligible', combined: 8.4, reasons: ['combined', 'ssc'] })
  })
  it('defers to the circular when the rule is subject-wise (BUET)', () => {
    expect(checkEligibility(BUET, 5, 5)).toEqual({ status: 'check_circular' })
  })
  it('needs both GPAs', () => {
    expect(checkEligibility(DU, null, 5)).toEqual({ status: 'invalid' })
  })
})

describe('gpaMarks', () => {
  it('matches the DU (x2 + x2 = 20) and MBBS (x8 + x12 = 100) formulas', () => {
    expect(gpaMarks('du_science', 5, 5)).toEqual({ marks: 20, outOf: 20 })
    expect(gpaMarks('du_science', 4.83, 4.5)).toEqual({ marks: 18.66, outOf: 20 })
    expect(gpaMarks('medical_mbbs', 5, 5)).toEqual({ marks: 100, outOf: 100 })
    expect(gpaMarks('medical_mbbs', 4.5, 4.0)).toEqual({ marks: 84, outOf: 100 })
    expect(gpaMarks('buet', 5, 5)).toBeNull()
  })
})

describe('guessValue', () => {
  it('quantifies negative-marking strategy at -0.25', () => {
    expect(guessValue(0.25)).toBeCloseTo(0.0625, 10)
    expect(guessValue(0.25, 1)).toBeCloseTo(1 / 6, 10)
    expect(guessValue(0.25, 2)).toBeCloseTo(0.375, 10)
    expect(guessValue(0.25, 3)).toBe(1)
    expect(guessValue(0)).toBe(0.25)
  })
  it('refuses impossible input', () => { expect(() => guessValue(0.25, 4)).toThrow() })
})

describe('formatting', () => {
  it('formats the countdown clock', () => {
    expect(clock(900)).toBe('15:00')
    expect(clock(61.9)).toBe('01:01')
    expect(clock(-3)).toBe('00:00')
  })
  it('computes percent with one decimal, including negative scores', () => {
    expect(percent({ correct: 20, wrong: 0, skipped: 0, score: 20, max_score: 20 })).toBe(100)
    expect(percent({ correct: 0, wrong: 35, skipped: 0, score: -8.75, max_score: 35 })).toBe(-25)
    expect(percent({ correct: 0, wrong: 0, skipped: 0, score: 0, max_score: 0 })).toBe(0)
  })
  it('namespaces locally saved answers', () => { expect(answersKey('abc')).toBe('admission-mock:abc') })
})
