/**
 * Earned "Premium": never paid. Learners earn tokens from real learning
 * (server-awarded XP) and spend them on Deep Research (Google-grounded AI).
 */
import { useCallback, useEffect, useState } from 'react'
import { Coins, ExternalLink, Loader2, Search, Trophy } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Markdown } from '../../lib/markdown'
import { deepResearch, errorMessage, getWallet, type ResearchReply, type Wallet } from './api'
import { bnDigits } from './sscPlan'
import './dibashala.css'

type Props = { lang: 'bn' | 'en'; userId: string | null; online: boolean; onSignIn: () => void }
type HistoryRow = { id: string; query: string; status: string; answer: string | null; sources: { title: string; uri: string }[]; created_at: string }

const TIER_BN: Record<Wallet['tier'], string> = { starter: 'শুরু', bronze: 'ব্রোঞ্জ', silver: 'সিলভার', gold: 'গোল্ড' }

export default function PremiumHub({ lang, userId, online, onSignIn }: Props) {
  const bn = lang === 'bn'
  const n = (x: number) => (bn ? bnDigits(x) : String(x))
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ResearchReply | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])

  const refresh = useCallback(async () => {
    if (!userId || !online || !supabase) return
    try { setWallet(await getWallet()) } catch (e) { setError(errorMessage(e, bn)) }
    const { data } = await supabase.from('research_requests').select('id, query, status, answer, sources, created_at')
      .eq('status', 'done').order('created_at', { ascending: false }).limit(10)
    setHistory((data ?? []) as HistoryRow[])
  }, [userId, online, bn])
  useEffect(() => { void refresh() }, [refresh])

  if (!userId) return (
    <section className="section-block dib"><div className="empty-state">
      <strong>{bn ? 'প্রিমিয়াম মানে টাকা নয় — শিখে টোকেন জেতো। শুরু করতে সাইন ইন করো।' : 'Premium is earned, never bought. Sign in to start.'}</strong>
      <button onClick={onSignIn}>{bn ? 'সাইন ইন' : 'Sign in'}</button></div></section>
  )

  const run = async () => {
    const q = query.trim()
    if (q.length < 8 || busy) return
    setBusy(true); setError(''); setResult(null)
    try { setResult(await deepResearch(q)); setQuery('') } catch (e) { setError(errorMessage(e, bn)) } finally { setBusy(false); void refresh() }
  }

  const canAfford = wallet ? wallet.balance >= wallet.research_cost && wallet.research_left_today > 0 : false
  const tierProgress = wallet?.next_tier_at ? Math.min(100, Math.round((wallet.lifetime_earned / wallet.next_tier_at) * 100)) : 100

  return (
    <section className="section-block dib" data-testid="premium-hub">
      <div className="section-heading"><div>
        <h2>{bn ? 'প্রিমিয়াম — শিখে অর্জন করো' : 'Premium — earned by learning'}</h2>
        <p>{bn ? 'কোনো টাকা লাগে না। পাঠ, কুইজ, রিভিশন আর স্পিকিং থেকে টোকেন জেতো।' : 'No money, ever. Earn tokens from lessons, quizzes, reviews and speaking.'}</p>
      </div></div>

      {!online && <p className="dib-error">{errorMessage({ message: 'offline' }, bn)}</p>}
      {wallet && (
        <div className="dib-wallet" data-testid="token-wallet">
          <div><Coins size={20} /><strong>{n(wallet.balance)}</strong><span>{bn ? 'টোকেন' : 'tokens'}</span></div>
          <div><Trophy size={20} /><strong className="small">{bn ? TIER_BN[wallet.tier] : wallet.tier}</strong>
            <span>{wallet.next_tier_at ? (bn ? `পরের স্তর ${n(wallet.next_tier_at)} টোকেনে` : `next tier at ${wallet.next_tier_at}`) : (bn ? 'সর্বোচ্চ স্তর' : 'top tier')}</span>
            <div className="progress-track"><div className="progress-fill purple-fill" style={{ width: `${tierProgress}%` }} /></div></div>
          <div><strong className="small">{n(wallet.earned_today)}/{n(wallet.daily_earn_cap)}</strong><span>{bn ? 'আজ অর্জিত' : 'earned today'}</span></div>
        </div>
      )}

      <div className="dib-earn">
        <b>{bn ? 'কীভাবে টোকেন পাবে' : 'How to earn'}</b>
        <ul>
          <li>{bn ? 'পাঠ শেষ করা: +২' : 'Finish a lesson: +2'}</li>
          <li>{bn ? 'কুইজে পাস: +৬' : 'Pass a quiz: +6'}</li>
          <li>{bn ? 'রিভিশন কার্ড আয়ত্ত: +৩' : 'Master a review card: +3'}</li>
          <li>{bn ? 'স্পিকিং সেশন (৪+ উত্তর): +২' : 'Speaking session (4+ replies): +2'}</li>
        </ul>
        <small>{bn ? 'দিনে সর্বোচ্চ ৩০ টোকেন। স্তর বাড়লে গবেষণা সস্তা হয় (১৫ → ১২ → ১০)।' : 'Max 30 tokens/day. Higher tiers make research cheaper (15 → 12 → 10).'}</small>
      </div>

      <div className="dib-research">
        <h3><Search size={16} /> {bn ? 'ডিপ রিসার্চ (ইন্টারনেট সূত্রসহ)' : 'Deep Research (with web sources)'}</h3>
        <form onSubmit={e => { e.preventDefault(); void run() }}>
          <textarea value={query} onChange={e => setQuery(e.target.value)} maxLength={500} rows={3} data-testid="research-input"
            placeholder={bn ? 'যেমন: "পদ্মা সেতু বাংলাদেশের অর্থনীতিতে কী প্রভাব ফেলেছে?"' : 'e.g. "How has the Padma Bridge affected Bangladesh\'s economy?"'} />
          <button type="submit" disabled={busy || !online || query.trim().length < 8 || !canAfford} data-testid="research-submit">
            {busy ? <Loader2 className="spin" size={16} /> : <Search size={16} />}
            {wallet ? (bn ? ` ${n(wallet.research_cost)} টোকেন খরচ করে খোঁজো` : ` Research for ${wallet.research_cost} tokens`) : (bn ? ' খোঁজো' : ' Research')}
          </button>
        </form>
        {wallet && !canAfford && <small className="ai-hint">{wallet.research_left_today <= 0
          ? (bn ? 'আজকের ৫টি গবেষণা শেষ।' : "You've used today's 5 research requests.")
          : (bn ? `আরও ${n(wallet.research_cost - wallet.balance)} টোকেন লাগবে।` : `You need ${wallet.research_cost - wallet.balance} more tokens.`)}</small>}
        {busy && <p className="ai-hint">{bn ? 'ইন্টারনেটে সূত্র খোঁজা হচ্ছে… (২০-৪০ সেকেন্ড)' : 'Searching the web… (20-40 s)'}</p>}
        {error && <p className="dib-error" role="alert">{error}</p>}
        {result && <ResearchView answer={result.answer} sources={result.sources} bn={bn} />}
      </div>

      {history.length > 0 && (
        <div className="dib-history">
          <h3>{bn ? 'আগের গবেষণা' : 'Past research'}</h3>
          {history.map(h => (
            <details key={h.id}><summary>{h.query}</summary>{h.answer && <ResearchView answer={h.answer} sources={h.sources} bn={bn} />}</details>
          ))}
        </div>
      )}
    </section>
  )
}

function ResearchView({ answer, sources, bn }: { answer: string; sources: { title: string; uri: string }[]; bn: boolean }) {
  return (
    <article className="dib-answer" data-testid="research-answer">
      <Markdown source={answer} />
      {sources.length > 0 && (
        <ol className="dib-sources">
          {sources.map((s, i) => (
            <li key={i}><a href={s.uri} target="_blank" rel="noopener noreferrer nofollow">{s.title || (bn ? 'সূত্র' : 'Source')} <ExternalLink size={11} /></a></li>
          ))}
        </ol>
      )}
      {sources.some((s) => /\.wikipedia\.org\//.test(s.uri)) && (
        <small className="ai-hint">{bn ? 'উইকিপিডিয়ার লেখা CC BY-SA 4.0 লাইসেন্সে ব্যবহৃত।' : 'Wikipedia text used under CC BY-SA 4.0.'}</small>
      )}
      <small className="ai-hint">{bn ? 'AI ভুল করতে পারে — গুরুত্বপূর্ণ তথ্য সূত্র খুলে যাচাই করো।' : 'AI can be wrong — open the sources to verify important facts.'}</small>
    </article>
  )
}
