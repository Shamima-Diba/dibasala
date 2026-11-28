/**
 * Learner preferences, persisted on the device (works signed-out and offline).
 * When signed in, name / class / language are also mirrored to
 * `public.profiles` (columns the learner may update under RLS).
 */
import { useCallback, useEffect, useState } from 'react'
import type { Lang } from './i18n'

export type Theme = 'system' | 'light' | 'dark'
export type Prefs = {
  lang: Lang
  theme: Theme
  /** Data saver: skip optional network work (images, auto-refresh of bundles). */
  dataSaver: boolean
  name: string
  /** Class 6–12; SSC candidates are class 9–10. */
  grade: number
  /** SSC exam year the learner is preparing for. */
  examYear: number
}

const KEY = 'dibasala-prefs'
export const DEFAULT_PREFS: Prefs = { lang: 'bn', theme: 'system', dataSaver: false, name: '', grade: 10, examYear: 2027 }

/** Coerce anything read from storage into a valid Prefs object. */
export function sanitizePrefs(raw: unknown): Prefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Prefs, unknown>>
  const int = (v: unknown, lo: number, hi: number, d: number) => {
    const n = typeof v === 'number' ? v : Number(v)
    return Number.isInteger(n) && n >= lo && n <= hi ? n : d
  }
  return {
    lang: r.lang === 'en' ? 'en' : 'bn',
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'system',
    dataSaver: r.dataSaver === true,
    name: typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '',
    grade: int(r.grade, 6, 12, DEFAULT_PREFS.grade),
    examYear: int(r.examYear, 2026, 2035, DEFAULT_PREFS.examYear),
  }
}

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return sanitizePrefs(JSON.parse(raw))
    // First run: honour the old standalone keys if present, else defaults.
    return { ...DEFAULT_PREFS }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function savePrefs(p: Prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* storage full/disabled: prefs stay in memory */ }
}

/** Resolve "system" against the OS setting. */
export function isDark(theme: Theme): boolean {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
}

export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const [systemDark, setSystemDark] = useState(() => isDark('system'))
  useEffect(() => { savePrefs(prefs) }, [prefs])
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSystemDark(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  const update = useCallback((patch: Partial<Prefs>) => setPrefs(p => sanitizePrefs({ ...p, ...patch })), [])
  const dark = prefs.theme === 'system' ? systemDark : prefs.theme === 'dark'
  return { prefs, update, dark }
}
