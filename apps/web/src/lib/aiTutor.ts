/**
 * Client for the `ai-tutor` Supabase Edge Function.
 * Uses the same resolved URL/key as the Supabase client (env vars with the
 * public project fallback), so a missing Vercel env var never breaks AI.
 *
 * Failures are thrown as errors that `friendlyError` (lib/i18n) maps to a
 * Bangla/English sentence; the server's raw text is kept only for classification.
 */
import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase'
import { AppError } from './i18n'

export type AiTutorAnswer = { answer: string; conversation_id?: string | null; grounded?: boolean }

export async function askAiTutor(question: string, opts: { lessonId?: string | null; conversationId?: string | null; timeoutMs?: number } = {}): Promise<AiTutorAnswer> {
  if (!supabase) throw new AppError('not_configured')
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AppError('offline')
  const { data: { session }, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  const token = session?.access_token
  if (!token) throw new AppError('signin', 401)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000)
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/ai-tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: SUPABASE_KEY },
      body: JSON.stringify({
        question,
        ...(opts.lessonId ? { lesson_id: opts.lessonId } : {}),
        ...(opts.conversationId ? { conversation_id: opts.conversationId } : {}),
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      let serverText = ''
      try {
        const payload = await res.json()
        if (typeof payload.error === 'string') serverText = payload.error
      } catch { /* non-JSON body (e.g. gateway HTML): classify by status */ }
      throw Object.assign(new Error(serverText || 'ai_tutor_failed'), { status: res.status })
    }
    return await res.json() as AiTutorAnswer
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw new AppError('timeout')
    throw e
  } finally {
    clearTimeout(timer)
  }
}
