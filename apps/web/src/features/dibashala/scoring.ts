/**
 * Word-level pronunciation / dictation scoring (pure, offline, no deps).
 *
 * We align the TARGET sentence with what the learner said (speech-to-text
 * transcript) or typed (dictation) using Levenshtein distance over words,
 * then back-trace to label every target word as correct / wrong / missed and
 * count extra words. Speech recognisers differ in casing, punctuation,
 * contractions and number formatting, so both sides are normalised first;
 * otherwise a learner who said everything right could score 60%.
 */

export type WordStatus = 'correct' | 'wrong' | 'missed'
export type AlignedWord = { word: string; status: WordStatus; heard?: string }
export type ScoreResult = { score: number; words: AlignedWord[]; extra: string[]; correct: number; total: number }

const CONTRACTIONS: Record<string, string> = {
  "can't": 'can not', cannot: 'can not', "won't": 'will not', "shan't": 'shall not',
  "i'm": 'i am', "let's": 'let us', "it's": 'it is', "that's": 'that is', "what's": 'what is',
  "there's": 'there is', "he's": 'he is', "she's": 'she is', "where's": 'where is', "who's": 'who is',
}
const SUFFIXES: [RegExp, string][] = [[/n't$/, ' not'], [/'re$/, ' are'], [/'ll$/, ' will'], [/'ve$/, ' have'], [/'m$/, ' am']]
const NUMBERS: Record<string, string> = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven',
  '8': 'eight', '9': 'nine', '10': 'ten', '11': 'eleven', '12': 'twelve', '20': 'twenty', '100': 'hundred',
}

/** Lower-case, unify apostrophes, strip punctuation, expand contractions and small numbers. */
export function normalizeWords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .replace(/-/g, ' ')
  const out: string[] = []
  for (const raw of cleaned.split(/\s+/)) {
    const w = raw.replace(/^'+|'+$/g, '')
    if (!w) continue
    let expanded = CONTRACTIONS[w]
    if (!expanded) {
      expanded = w
      for (const [re, rep] of SUFFIXES) if (re.test(w)) { expanded = w.replace(re, rep); break }
    }
    for (const part of expanded.split(' ')) if (part) out.push(NUMBERS[part] ?? part)
  }
  return out
}

/**
 * Align target vs heard words. O(n·m) with n,m ≤ ~60 for a sentence, so it is
 * instant even on low-end phones. Inputs longer than 200 words are truncated.
 */
export function alignWords(target: string, heard: string): ScoreResult {
  const t = normalizeWords(target).slice(0, 200)
  const h = normalizeWords(heard).slice(0, 200)
  const n = t.length, m = h.length
  if (n === 0) return { score: 0, words: [], extra: h, correct: 0, total: 0 }

  // dp[i][j] = edit distance between t[0..i) and h[0..j)
  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0); row[0] = i; return row
  })
  for (let j = 0; j <= m; j++) dp[0][j] = j
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sub = dp[i - 1][j - 1] + (t[i - 1] === h[j - 1] ? 0 : 1)
      dp[i][j] = Math.min(sub, dp[i - 1][j] + 1, dp[i][j - 1] + 1)
    }
  }

  // Back-trace. Preference order: match/substitute, then deletion, then insertion.
  const words: AlignedWord[] = []
  const extra: string[] = []
  let i = n, j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (t[i - 1] === h[j - 1] ? 0 : 1)) {
      words.push(t[i - 1] === h[j - 1]
        ? { word: t[i - 1], status: 'correct' }
        : { word: t[i - 1], status: 'wrong', heard: h[j - 1] })
      i--; j--
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      words.push({ word: t[i - 1], status: 'missed' }); i--
    } else {
      extra.push(h[j - 1]); j--
    }
  }
  words.reverse(); extra.reverse()
  const correct = words.filter(w => w.status === 'correct').length
  // Extra words cost a little so "say everything twice" cannot reach 100%.
  const penalty = Math.min(extra.length, n) * 0.5
  const score = Math.max(0, Math.round(((correct - penalty) / n) * 100))
  return { score, words, extra, correct, total: n }
}

/** Learner-facing band, Bangla first. */
export function scoreBand(score: number): { bn: string; en: string; tone: 'great' | 'good' | 'try' } {
  if (score >= 90) return { bn: 'চমৎকার!', en: 'Excellent!', tone: 'great' }
  if (score >= 70) return { bn: 'ভালো হয়েছে', en: 'Good', tone: 'good' }
  return { bn: 'আবার চেষ্টা করো', en: 'Try again', tone: 'try' }
}
