/**
 * Spaced-repetition review (Leitner boxes 1–6, intervals 0/1/3/7/16/35 days).
 * Cards are created server-side from wrong quiz answers; grading happens in
 * `public.answer_review`, which only accepts the learner's own due cards.
 */
import { useCallback, useEffect, useState } from 'react'
import { Brain, CheckCircle2, XCircle } from 'lucide-react'
import { bnDigits, friendlyError } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { Skeleton } from './Skeleton'

type DueCard = { question_id: string; quiz_id: string; prompt_bn: string; options: { id: string; text_bn: string }[]; box: number; due_at: string; lapses: number }
type ReviewResult = { is_correct: boolean; correct_option_id: string; explanation_bn: string | null; box: number; next_due_at: string; xp_awarded: number }

export function ReviewSession({ lang, userId, online, onChanged, onSignIn }: {
  lang: 'bn' | 'en'; userId: string | null; online: boolean; onChanged: () => void; onSignIn: () => void
}) {
  const bn = lang === 'bn'
  const [cards, setCards] = useState<DueCard[]>([])
  const [idx, setIdx] = useState(0)
  const [choice, setChoice] = useState<string | null>(null)
  const [result, setResult] = useState<ReviewResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [stats, setStats] = useState({ right: 0, wrong: 0, xp: 0 })

  const load = useCallback(async () => {
    if (!supabase || !userId || !online) return
    setLoading(true); setError('')
    const { data, error } = await supabase.rpc('get_due_reviews', { p_limit: 20 })
    setLoading(false)
    if (error) { setError(friendlyError(error, lang)); return }
    setCards((data ?? []) as DueCard[]); setIdx(0); setChoice(null); setResult(null)
  }, [userId, online])
  useEffect(() => { void load() }, [load])

  if (!userId) return (
    <section className="section-block"><div className="empty-state"><Brain size={24} />
      <strong>{bn ? 'রিভিশন কার্ড দেখতে সাইন ইন করো।' : 'Sign in to see your review cards.'}</strong>
      <button onClick={onSignIn}>{bn ? 'সাইন ইন' : 'Sign in'}</button></div></section>)
  if (!online) return (
    <section className="section-block"><div className="empty-state"><Brain size={24} />
      <strong>{bn ? 'রিভিশন যাচাই করতে ইন্টারনেট লাগবে। ততক্ষণ ডাউনলোড করা পাঠ পড়ো।' : 'Review grading needs internet. Read your downloaded lessons meanwhile.'}</strong></div></section>)

  const card = cards[idx]
  const submit = async () => {
    if (!supabase || !card || !choice) return
    setLoading(true); setError('')
    const { data, error } = await supabase.rpc('answer_review', { p_question_id: card.question_id, p_option_id: choice })
    setLoading(false)
    if (error) { setError(friendlyError(error, lang)); return }
    const r = data as ReviewResult
    setResult(r)
    setStats(s => ({ right: s.right + (r.is_correct ? 1 : 0), wrong: s.wrong + (r.is_correct ? 0 : 1), xp: s.xp + (r.xp_awarded ?? 0) }))
    onChanged()
  }
  const next = () => { setIdx(i => i + 1); setChoice(null); setResult(null) }

  return (
    <section className="section-block review-session">
      <div className="section-heading"><div>
        <h2>{bn ? 'স্মার্ট রিভিশন' : 'Smart review'}</h2>
        <p>{bn ? 'ভুল করা প্রশ্ন সঠিক সময়ে ফিরে আসে — ১, ৩, ৭, ১৬ ও ৩৫ দিন পর। ৬ নম্বর বাক্সে পৌঁছালে প্রশ্নটি আয়ত্ত হয়।'
               : 'Missed questions come back at the right time — after 1, 3, 7, 16 and 35 days. Box 6 means mastered.'}</p>
      </div></div>
      {error && <p className="friendly-error" role="alert">{error}</p>}
      {loading && !card && <Skeleton lines={4} label={bn ? 'লোড হচ্ছে' : 'Loading'} />}
      {!loading && !card && (
        <div className="empty-state" data-testid="review-empty"><CheckCircle2 size={24} />
          <strong>{idx > 0
            ? (bn ? `আজকের রিভিশন শেষ! সঠিক ${bnDigits(stats.right)}, ভুল ${bnDigits(stats.wrong)}, +${bnDigits(stats.xp)} XP` : `Done for today! ${stats.right} right, ${stats.wrong} wrong, +${stats.xp} XP`)
            : (bn ? 'এখন কোনো রিভিশন বাকি নেই। কুইজ দিলে ভুল প্রশ্নগুলো এখানে আসবে।' : 'Nothing due. Questions you miss in quizzes will appear here.')}</strong>
        </div>)}
      {card && (
        <div className="rv-card" data-testid="review-card">
          <div className="rv-meta"><span>{bn ? `${bnDigits(idx + 1)} / ${bnDigits(cards.length)}` : `${idx + 1} / ${cards.length}`}</span><span>{bn ? `বাক্স ${bnDigits(card.box)}/৬` : `Box ${card.box}/6`}</span></div>
          <h3 className="rv-prompt">{card.prompt_bn}</h3>
          <div className="rv-options">
            {card.options.map(o => {
              const state = result ? (o.id === result.correct_option_id ? 'right' : o.id === choice ? 'wrong' : '') : (o.id === choice ? 'picked' : '')
              return (
                <button key={o.id} className={`rv-option ${state}`} disabled={!!result} onClick={() => setChoice(o.id)}>
                  {o.text_bn}
                </button>)
            })}
          </div>
          {result && (
            <div className={`rv-feedback ${result.is_correct ? 'ok' : 'bad'}`}>
              {result.is_correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <div>
                <b>{result.is_correct
                  ? (bn ? `সঠিক! পরের রিভিশন: ${new Date(result.next_due_at).toLocaleDateString('bn-BD')}` : `Correct! Next review: ${new Date(result.next_due_at).toLocaleDateString('en-GB')}`)
                  : (bn ? 'ভুল — কার্ডটি আবার বাক্স ১-এ গেল।' : 'Not quite — card goes back to box 1.')}</b>
                {result.xp_awarded > 0 && <p>+{bn ? bnDigits(result.xp_awarded) : result.xp_awarded} XP · {bn ? 'আয়ত্ত হয়েছে!' : 'Mastered!'}</p>}
                {result.explanation_bn && <p>{result.explanation_bn}</p>}
              </div>
            </div>)}
          <button className="auth-submit" data-testid="review-submit" disabled={loading || (!result && !choice)} onClick={() => { void (result ? next() : submit()) }}>
            {result ? (bn ? 'পরের প্রশ্ন' : 'Next') : (bn ? 'উত্তর যাচাই করো' : 'Check answer')}
          </button>
        </div>)}
    </section>
  )
}
