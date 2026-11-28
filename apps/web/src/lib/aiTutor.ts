/**
 * Client for the `ai-tutor` Supabase Edge Function.
 * Uses the same resolved URL/key as the Supabase client (env vars with the
 * public project fallback), so a missing Vercel env var never breaks AI.
 */
import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase'

export type AiTutorAnswer = { answer: string; conversation_id?: string | null; grounded?: boolean }

export async function askAiTutor(question: string, opts: { lessonId?: string | null; conversationId?: string | null; timeoutMs?: number } = {}): Promise<AiTutorAnswer> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data: { session }, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  const token = session?.access_token
  if (!token) throw new Error('Sign in before using AI Tutor.')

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
      let message = `AI Tutor request failed (${res.status})`
      try {
        const payload = await res.json()
        if (typeof payload.error === 'string') message = payload.error
      } catch { /* retain generic status */ }
      throw new Error(message)
    }
    return await res.json() as AiTutorAnswer
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw new Error('AI Tutor timed out. Please try again.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}
