/**
 * Offline outbox: learner actions taken without internet are stored locally
 * and replayed to Supabase when connectivity returns.
 *
 * Correctness guarantees
 *  - Exactly-once grading: every quiz attempt carries a client-generated UUID
 *    (`client_attempt_id`). The server RPC `submit_quiz_attempt_v2` is
 *    idempotent on (user, client_attempt_id), so a retry after a dropped
 *    response returns the original result (replayed=true) and never awards XP
 *    twice.
 *  - Grading stays server-side: answer keys are never shipped to the device,
 *    so offline attempts are graded at sync time (no client-side cheating).
 *  - Single flusher: `navigator.locks` (when available) prevents two tabs from
 *    replaying the same item concurrently; an in-module flag covers the rest.
 *  - Ownership: an item recorded while signed in as user A is never uploaded
 *    under user B. Items recorded as a guest are claimed by the first account
 *    that signs in on this device (the learner is told this in the UI).
 *  - Error classes: transient errors (network, 5xx, rate-limit) back off
 *    exponentially (30 s → 6 h); permanent validation errors (22023 invalid
 *    input, P0002 not found, 42501 permission) move the item to `dead` so it
 *    stops retrying but remains visible to the learner.
 */
import { supabase } from './supabase'
import { idbAll, idbDelete, idbSet } from './offlineDb'

export type QuizPayload = { quiz_id: string; answers: Record<string, string>; course_slug?: string }
export type LessonPayload = { lesson_id: string; seconds_spent: number }

export type OutboxItem =
  | OutboxBase & { kind: 'quiz_attempt'; payload: QuizPayload }
  | OutboxBase & { kind: 'lesson_complete'; payload: LessonPayload }

type OutboxBase = {
  id: string               // also the client_attempt_id for quiz attempts
  user_id: string | null   // owner at record time (null = guest)
  created_at: string
  attempts: number
  next_try_at: number      // epoch ms
  status: 'pending' | 'dead'
  last_error?: string
}

export type SyncedResult = { item: OutboxItem; result: Record<string, unknown> }
export type FlushReport = { synced: SyncedResult[]; failed: number; dead: number; skipped: number }

const PERMANENT_CODES = new Set(['22023', 'P0002', '42501', '23503', '22P02'])
const BASE_DELAY_MS = 30_000
const MAX_DELAY_MS = 6 * 60 * 60 * 1000

export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // RFC 4122 v4 fallback for old Android WebViews lacking randomUUID.
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function backoffDelay(attempts: number): number {
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1))
}

/**
 * Record an action for later sync. For quiz attempts pass the attempt's
 * client id so an attempt that may already have reached the server (dropped
 * response) is replayed under the same idempotency key, not graded twice.
 */
export async function enqueue(kind: 'quiz_attempt', payload: QuizPayload, userId: string | null, id?: string): Promise<OutboxItem>
export async function enqueue(kind: 'lesson_complete', payload: LessonPayload, userId: string | null, id?: string): Promise<OutboxItem>
export async function enqueue(kind: OutboxItem['kind'], payload: QuizPayload | LessonPayload, userId: string | null, id?: string): Promise<OutboxItem> {
  // A lesson completion is naturally idempotent; de-duplicate locally too.
  if (kind === 'lesson_complete') {
    const existing = (await listOutbox()).find(i => i.kind === 'lesson_complete'
      && i.payload.lesson_id === (payload as LessonPayload).lesson_id && i.status === 'pending')
    if (existing) return existing
  }
  const item = {
    id: id ?? uuid(), kind, payload, user_id: userId,
    created_at: new Date().toISOString(), attempts: 0, next_try_at: 0, status: 'pending',
  } as OutboxItem
  await idbSet('outbox', item.id, item)
  notify()
  return item
}

export async function listOutbox(): Promise<OutboxItem[]> {
  const items = await idbAll<OutboxItem>('outbox')
  return items.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export async function discard(id: string) { await idbDelete('outbox', id); notify() }

// --- change notifications (same tab + other tabs) ---------------------------
type Listener = () => void
const listeners = new Set<Listener>()
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dibasala-outbox') : null
channel?.addEventListener('message', () => listeners.forEach(l => l()))
function notify() { listeners.forEach(l => l()); channel?.postMessage('changed') }
export function subscribe(l: Listener): () => void { listeners.add(l); return () => listeners.delete(l) }

// --- flushing -----------------------------------------------------------------
let flushing: Promise<FlushReport> | null = null

/** Replay due outbox items for the signed-in user. Safe to call often. */
export function flushOutbox(currentUserId: string | null, opts: { force?: boolean } = {}): Promise<FlushReport> {
  if (flushing) return flushing
  const run = async () => {
    const locks = (typeof navigator !== 'undefined' ? navigator.locks : undefined)
    return locks
      ? locks.request('dibasala-outbox-flush', { ifAvailable: true }, async lock =>
          lock ? doFlush(currentUserId, opts.force ?? false) : { synced: [], failed: 0, dead: 0, skipped: 0 })
      : doFlush(currentUserId, opts.force ?? false)
  }
  flushing = run().finally(() => { flushing = null })
  return flushing
}

async function doFlush(userId: string | null, force: boolean): Promise<FlushReport> {
  const report: FlushReport = { synced: [], failed: 0, dead: 0, skipped: 0 }
  if (!supabase || !userId) return report
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return report
  const now = Date.now()
  for (const item of await listOutbox()) {
    if (item.status === 'dead') { report.dead++; continue }
    if (item.user_id && item.user_id !== userId) { report.skipped++; continue }
    if (!force && item.next_try_at > now) { report.skipped++; continue }
    try {
      const result = await send(item)
      await idbDelete('outbox', item.id)
      report.synced.push({ item, result })
    } catch (err) {
      const { code, message } = describe(err)
      const next: OutboxItem = { ...item, user_id: item.user_id ?? userId, attempts: item.attempts + 1, last_error: message }
      if (code === '28000') {
        // Session expired: keep pending, no penalty; the next sign-in retries.
        next.attempts = item.attempts
      } else if (code && PERMANENT_CODES.has(code)) {
        next.status = 'dead'
        report.dead++
      } else {
        next.next_try_at = Date.now() + backoffDelay(next.attempts)
        report.failed++
      }
      await idbSet('outbox', item.id, next)
      // Network is gone: stop hammering, the `online` event will retry.
      if (!code && isNetworkError(err)) break
    }
  }
  if (report.synced.length || report.dead || report.failed) notify()
  return report
}

async function send(item: OutboxItem): Promise<Record<string, unknown>> {
  if (!supabase) throw new Error('Supabase is not configured')
  if (item.kind === 'quiz_attempt') {
    const { data, error } = await supabase.rpc('submit_quiz_attempt_v2', {
      p_quiz_id: item.payload.quiz_id,
      p_answers: item.payload.answers,
      p_client_attempt_id: item.id,
      p_source: 'offline_sync',
    })
    if (error) throw error
    return data as Record<string, unknown>
  }
  const { data, error } = await supabase.rpc('complete_lesson', {
    p_lesson_id: item.payload.lesson_id,
    p_seconds_spent: Math.max(0, Math.round(item.payload.seconds_spent)),
  })
  if (error) throw error
  return data as Record<string, unknown>
}

function describe(err: unknown): { code?: string; message: string } {
  const e = err as { code?: string; message?: string }
  return { code: typeof e?.code === 'string' && e.code ? e.code : undefined, message: e?.message ?? String(err) }
}

function isNetworkError(err: unknown) {
  const m = (err as { message?: string })?.message ?? ''
  return err instanceof TypeError || /fetch|network|Failed to fetch|Load failed/i.test(m)
}
