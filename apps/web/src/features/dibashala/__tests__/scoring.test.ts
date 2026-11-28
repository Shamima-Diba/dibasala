import { describe, expect, it } from 'vitest'
import { alignWords, normalizeWords, scoreBand } from '../scoring'

describe('normalizeWords', () => {
  it('ignores case, punctuation and curly apostrophes', () => {
    expect(normalizeWords('Hello, WORLD!  It’s fine.')).toEqual(['hello', 'world', 'it', 'is', 'fine'])
  })
  it('expands contractions the way recognisers vary', () => {
    expect(normalizeWords("I can't go, they're late")).toEqual(['i', 'can', 'not', 'go', 'they', 'are', 'late'])
    expect(normalizeWords('I cannot')).toEqual(['i', 'can', 'not'])
    expect(normalizeWords("won't")).toEqual(['will', 'not'])
  })
  it('maps small digits to words (STT often returns "2")', () => {
    expect(normalizeWords('I have 2 brothers')).toEqual(['i', 'have', 'two', 'brothers'])
  })
  it('handles empty / whitespace / symbols-only input', () => {
    expect(normalizeWords('')).toEqual([])
    expect(normalizeWords('   ...!!  ')).toEqual([])
  })
})

describe('alignWords', () => {
  it('scores a perfect reading 100 regardless of formatting', () => {
    const r = alignWords('I go to school every day.', 'i go to school every day')
    expect(r.score).toBe(100)
    expect(r.words.every(w => w.status === 'correct')).toBe(true)
  })
  it('labels substitutions and missing words', () => {
    const r = alignWords('My mother cooks rice and fish', 'my mother cook rice fish')
    expect(r.words.map(w => w.status)).toEqual(['correct', 'correct', 'wrong', 'correct', 'missed', 'correct'])
    expect(r.words[2].heard).toBe('cook')
    expect(r.correct).toBe(4)
    expect(r.score).toBe(67)
  })
  it('penalises extra words so repeating cannot reach 100', () => {
    const r = alignWords('Please open the window', 'please please open the the window')
    expect(r.correct).toBe(4)
    expect(r.extra).toHaveLength(2)
    expect(r.score).toBe(75)
  })
  it('never goes below 0 and handles an empty attempt', () => {
    expect(alignWords('It is raining today', '').score).toBe(0)
    expect(alignWords('Hi', 'a b c d e f').score).toBe(0)
    expect(alignWords('', 'anything')).toMatchObject({ score: 0, total: 0 })
  })
  it('treats contraction vs expanded form as equal', () => {
    expect(alignWords("I didn't go to school", 'I did not go to school').score).toBe(100)
  })
})

describe('scoreBand', () => {
  it('maps thresholds', () => {
    expect(scoreBand(95).tone).toBe('great')
    expect(scoreBand(70).tone).toBe('good')
    expect(scoreBand(69).tone).toBe('try')
  })
})
