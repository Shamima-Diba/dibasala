/**
 * Client for the `dibashala-ai` edge function and the token RPCs.
 * Error codes from the server are mapped to friendly Bangla/English messages.
 */
import { SUPABASE_KEY, SUPABASE_URL, supabase } from '../../lib/supabase'

export type Correction = { needed: boolean; you_said: string; better: string; tip_bn: string }
export type SpeakingReply = { reply: string; correction: Correction; new_words: { word: string; meaning_bn: string }[]; conversation_id: string | null; user_turns: number; saved: boolean }
export type AskReply = { answer: string; conversation_id: string | null }
export type ResearchReply = { request_id: string; answer: string; sources: { title: string; uri: string }[]; engine?: 'google_search' | 'wikipedia'; cost: number; balance: number }
export type Wallet = {
  balance: number; lifetime_earned: number; earned_today: number; daily_earn_cap: number
  tier: 'starter' | 'bronze' | 'silver' | 'gold'; next_tier_at: number | null; research_cost: number; research_left_today: number
}
export type SpeakingAward = { xp_awarded: number; tokens_awarded: number; user_turns: number; reason: 'awarded' | 'already_awarded' | 'need_4_turns' | 'daily_cap' }

export class DibashalaError extends Error {
  constructor(public code: string, public status: number) { super(code) }
}

export function errorMessage(e: unknown, bn: boolean): string {
  const code = e instanceof DibashalaError ? e.code : (e as Error)?.message ?? 'failed'
  const m: Record<string, [string, string]> = {
    insufficient_tokens: ['যথেষ্ট টোকেন নেই। পাঠ, কুইজ, রিভিশন বা স্পিকিং করে টোকেন জেতো।', 'Not enough tokens. Earn them with lessons, quizzes, reviews or speaking.'],
    user_limit: ['আজকের সীমা শেষ — কাল আবার চেষ্টা করো।', "You've reached today's limit — try again tomorrow."],
    global_limit: ['আজ সবার জন্য বিনামূল্যের AI সীমা শেষ হয়েছে। কাল আবার চেষ্টা করো।', "Today's free AI capacity for everyone is used up. Please try tomorrow."],
    research_unavailable: ['গবেষণা এখন করা যায়নি — তোমার টোকেন ফেরত দেওয়া হয়েছে।', 'Research failed — your tokens were refunded.'],
    blocked: ['এই বিষয়ে উত্তর দেওয়া যাবে না — টোকেন ফেরত দেওয়া হয়েছে।', 'This topic is not allowed — tokens refunded.'],
    timeout: ['সংযোগ ধীর — আবার চেষ্টা করো।', 'Connection is slow — please try again.'],
    offline: ['ইন্টারনেট নেই। অফলাইনে Listening অনুশীলন করতে পারো।', 'You are offline. Listening practice still works offline.'],
    signin: ['সাইন ইন করো।', 'Please sign in.'],
  }
  const hit = m[code]
  if (hit) return hit[bn ? 0 : 1]
  return bn ? 'কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করো।' : 'Something went wrong, please try again.'
}

async function call<T>(body: Record<string, unknown>, timeoutMs: number): Promise<T> {
  if (!supabase) throw new DibashalaError('failed', 0)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new DibashalaError('offline', 0)
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new DibashalaError('signin', 401)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/dibashala-ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) throw new DibashalaError(typeof payload.error === 'string' ? payload.error : 'failed', res.status)
    return payload as T
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw new DibashalaError('timeout', 0)
    if (e instanceof DibashalaError) throw e
    throw new DibashalaError('offline', 0)
  } finally {
    clearTimeout(timer)
  }
}

export const speakTurn = (scenario_id: string, message: string, conversation_id: string | null) =>
  call<SpeakingReply>({ mode: 'speaking', scenario_id, message, ...(conversation_id ? { conversation_id } : {}) }, 25_000)

export const askEnglish = (question: string, conversation_id: string | null) =>
  call<AskReply>({ mode: 'ask', question, ...(conversation_id ? { conversation_id } : {}) }, 30_000)

export const deepResearch = (query: string) => call<ResearchReply>({ mode: 'research', query }, 60_000)

export async function getWallet(): Promise<Wallet> {
  if (!supabase) throw new DibashalaError('failed', 0)
  const { data, error } = await supabase.rpc('my_token_wallet')
  if (error) throw new DibashalaError(error.code === '28000' ? 'signin' : 'failed', 0)
  return data as Wallet
}

export async function completeSpeaking(conversationId: string): Promise<SpeakingAward> {
  if (!supabase) throw new DibashalaError('failed', 0)
  const { data, error } = await supabase.rpc('complete_speaking_session', { p_conversation_id: conversationId })
  if (error) throw new DibashalaError('failed', 0)
  return data as SpeakingAward
}
