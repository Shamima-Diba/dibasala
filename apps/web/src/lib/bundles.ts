/**
 * Offline course bundles.
 *
 * A bundle is the full published content of one course (lessons + quiz
 * questions WITHOUT answer keys) produced server-side by the
 * `public.get_course_bundle(slug)` RPC. Each bundle carries an md5 `version`
 * of its content; `public.get_bundle_versions()` lets us check every
 * downloaded course for updates in a single tiny request (~40 bytes/course),
 * which matters on metered 2G/3G connections.
 */
import { supabase } from './supabase'
import { idbAll, idbDelete, idbGet, idbSet } from './offlineDb'

export type BundleQuestion = { id: string; prompt_bn: string; options: { id: string; text_bn: string }[]; sort_order: number }
export type BundleQuiz = { id: string; lesson_id: string | null; title_bn: string; title_en: string | null; pass_percent: number; questions: BundleQuestion[] }
export type BundleLesson = { id: string; slug: string; title_bn: string; title_en: string | null; body_markdown: string; sort_order: number; chapter_id: string | null; estimated_minutes: number | null }
export type CourseBundle = {
  schema: number
  version: string
  generated_at: string
  course: { id: string; slug: string; title_bn: string; title_en: string | null; subject: string | null; subject_code: string | null; grade_level: number | null; description: string | null }
  lessons: BundleLesson[]
  quizzes: BundleQuiz[]
}
export type StoredBundle = CourseBundle & { downloaded_at: string; bytes: number }

const SUPPORTED_SCHEMA = 1

/** Runtime shape check so a corrupted/partial response is never persisted. */
export function isValidBundle(value: unknown): value is CourseBundle {
  const b = value as CourseBundle
  return !!b && typeof b === 'object'
    && b.schema === SUPPORTED_SCHEMA
    && typeof b.version === 'string' && b.version.length > 0
    && !!b.course && typeof b.course.id === 'string' && typeof b.course.slug === 'string'
    && Array.isArray(b.lessons) && Array.isArray(b.quizzes)
    && b.lessons.every(l => typeof l.id === 'string' && typeof l.body_markdown === 'string')
    && b.quizzes.every(q => typeof q.id === 'string' && Array.isArray(q.questions))
}

export async function fetchBundle(slug: string): Promise<CourseBundle> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('get_course_bundle', { p_course_slug: slug })
  if (error) throw error
  if (data === null) throw new Error('COURSE_NOT_FOUND')
  if (!isValidBundle(data)) throw new Error('INVALID_BUNDLE')
  return data
}

/** Download (or refresh) a course for offline use. Returns the stored bundle. */
export async function downloadBundle(slug: string): Promise<StoredBundle> {
  const bundle = await fetchBundle(slug)
  const stored: StoredBundle = {
    ...bundle,
    downloaded_at: new Date().toISOString(),
    bytes: new Blob([JSON.stringify(bundle)]).size,
  }
  await idbSet('bundles', slug, stored)
  return stored
}

export const getBundle = (slug: string) => idbGet<StoredBundle>('bundles', slug)
export const listBundles = () => idbAll<StoredBundle>('bundles')
export const removeBundle = (slug: string) => idbDelete('bundles', slug)

/** Find a downloaded quiz (and its course) by quiz id, for offline quiz taking. */
export async function findOfflineQuiz(quizId: string): Promise<{ bundle: StoredBundle; quiz: BundleQuiz } | null> {
  for (const bundle of await listBundles()) {
    const quiz = bundle.quizzes.find(q => q.id === quizId)
    if (quiz) return { bundle, quiz }
  }
  return null
}

/**
 * Compare local bundle versions to the server and return slugs that are stale.
 * Courses that were unpublished server-side are reported in `removed`.
 */
export async function checkForUpdates(): Promise<{ stale: string[]; removed: string[] }> {
  if (!supabase) return { stale: [], removed: [] }
  const local = await listBundles()
  if (!local.length) return { stale: [], removed: [] }
  const { data, error } = await supabase.rpc('get_bundle_versions')
  if (error) throw error
  const remote = new Map((data as { slug: string; version: string }[] ?? []).map(r => [r.slug, r.version]))
  const stale: string[] = []
  const removed: string[] = []
  for (const b of local) {
    const v = remote.get(b.course.slug)
    if (v === undefined) removed.push(b.course.slug)
    else if (v !== b.version) stale.push(b.course.slug)
  }
  return { stale, removed }
}

/** Refresh all stale bundles; failures for one course do not block others. */
export async function refreshStaleBundles(): Promise<{ updated: string[]; failed: string[] }> {
  const { stale } = await checkForUpdates()
  const updated: string[] = []
  const failed: string[] = []
  for (const slug of stale) {
    try { await downloadBundle(slug); updated.push(slug) } catch { failed.push(slug) }
  }
  return { updated, failed }
}
