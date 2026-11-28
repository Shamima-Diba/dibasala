/**
 * সৃজনশীল (creative question) practice.
 *
 * Works offline after the first load (bank cached in IndexedDB), costs no
 * tokens, and mirrors the real exam: write on paper, then reveal the marking
 * points and tick what you covered for an honest mark estimate. Optional AI
 * feedback marks one typed part at a time through the existing ai-tutor
 * function (counts as one of the 10 free daily questions).
 */
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Bot, CheckCircle2, ChevronRight, Eye, PenLine, RotateCcw, Sparkles } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { idbGet, idbSet } from '../../lib/offlineDb'
import { askAiTutor } from '../../lib/aiTutor'
import { Markdown } from '../../lib/markdown'
import { friendlyError, num } from '../../lib/i18n'
import { Skeleton } from '../../components/Skeleton'
import { buildMarkingPrompt, fmtMarks, partScore, questionScore, type CqPart, type CreativeQuestion } from './logic'

const SUBJECTS: Record<string, [string, string]> = {
  ssc_physics: ['পদার্থবিজ্ঞান', 'Physics'], ssc_chemistry: ['রসায়ন', 'Chemistry'], ssc_biology: ['জীববিজ্ঞান', 'Biology'],
  ssc_math: ['গণিত', 'Mathematics'], ssc_higher_math: ['উচ্চতর গণিত', 'Higher Math'], ssc_ict: ['আইসিটি', 'ICT'], ssc_bgs: ['বাংলাদেশ ও বিশ্বপরিচয়', 'BGS'],
}
const CACHE_KEY = 'cq-bank-v1'
const PROGRESS_KEY = 'dibasala-cq-progress'
type Progress = Record<string, { best: number; max: number; at: string }>

function readProgress(): Progress {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') as Progress } catch { return {} }
}

export type CqFocus = { subject: string; chapter: number } | null

export default function CQPractice({ lang, online, userId, onSignIn, focus = null }: {
  lang: 'bn' | 'en'; online: boolean; userId: string | null; onSignIn: () => void; focus?: CqFocus
}) {
  const bn = lang === 'bn'
  const [bank, setBank] = useState<CreativeQuestion[] | null>(null)
  const [error, setError] = useState('')
  const [subject, setSubject] = useState<string>(focus?.subject ?? '')
  const [open, setOpen] = useState<CreativeQuestion | null>(null)
  const [progress, setProgress] = useState<Progress>(readProgress)

  useEffect(() => {
    let off = false
    void (async () => {
      const cached = await idbGet<CreativeQuestion[]>('meta', CACHE_KEY).catch(() => undefined)
      if (cached && !off) setBank(cached)
      if (!online || !supabase) { if (!cached && !off) setError(bn ? 'সৃজনশীল প্রশ্ন একবার অনলাইনে খুললে পরে অফলাইনেও পাবে।' : 'Open once online to use creative questions offline.'); return }
      const { data, error: e } = await supabase.from('creative_questions')
        .select('id, slug, subject_code, chapter_no, syllabus_year, stem_bn, parts, source_note, sort_order')
        .eq('status', 'published').order('subject_code').order('chapter_no').order('sort_order')
      if (off) return
      if (e) { if (!cached) setError(friendlyError(e, lang)); return }
      setBank(data as CreativeQuestion[]); setError('')
      await idbSet('meta', CACHE_KEY, data).catch(() => {})
    })()
    return () => { off = true }
  }, [online, lang, bn])

  // Deep link from the syllabus: open the first question of that chapter.
  useEffect(() => {
    if (!bank || !focus) return
    setSubject(focus.subject)
    const q = bank.find(x => x.subject_code === focus.subject && x.chapter_no === focus.chapter)
    if (q) setOpen(q)
  }, [bank, focus])

  const subjects = useMemo(() => [...new Set((bank ?? []).map(q => q.subject_code))], [bank])
  const activeSubject = subject && subjects.includes(subject) ? subject : subjects[0] ?? ''
  const list = (bank ?? []).filter(q => q.subject_code === activeSubject)

  const saveResult = (q: CreativeQuestion, got: number, max: number) => {
    setProgress(old => {
      const prev = old[q.slug]
      if (prev && prev.best >= got) return old
      const next = { ...old, [q.slug]: { best: got, max, at: new Date().toISOString() } }
      try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(next)) } catch { /* storage full */ }
      return next
    })
  }

  if (open) return <CqSession bn={bn} lang={lang} q={open} online={online} userId={userId} onSignIn={onSignIn}
    onBack={() => setOpen(null)} onScore={(g, m) => saveResult(open, g, m)} />

  return (
    <section className="section-block" data-testid="cq-home">
      <div className="hero-card cq-hero">
        <span className="hero-kicker"><PenLine size={14} />{bn ? 'সৃজনশীল অনুশীলন' : 'Creative questions'}</span>
        <h2>{bn ? 'খাতায় লেখো, নিজে নম্বর দাও' : 'Write on paper, mark yourself'}</h2>
        <p>{bn
          ? 'SSC-র লিখিত অংশের বেশিরভাগ নম্বর সৃজনশীলে। উদ্দীপক পড়ে ক-খ-গ-ঘ খাতায় লেখো, তারপর মূল্যায়নের পয়েন্ট মিলিয়ে নম্বর দেখো — নেট ছাড়াও চলে।'
          : 'Most SSC written marks come from creative questions. Read the stimulus, answer ক–ঘ on paper, then tick the marking points to see your score — works offline.'}</p>
      </div>
      {error && <p className="friendly-error" role="alert">{error}</p>}
      {!bank && !error && <Skeleton lines={4} label={bn ? 'লোড হচ্ছে' : 'Loading'} />}
      {bank && (
        <>
          <div className="chip-scroll" role="tablist">
            {subjects.map(s => (
              <button key={s} role="tab" aria-selected={activeSubject === s} className={`filter-chip ${activeSubject === s ? 'selected' : ''}`} onClick={() => setSubject(s)}>
                {SUBJECTS[s]?.[bn ? 0 : 1] ?? s}
              </button>))}
          </div>
          <div className="list-card">
            {list.map((q, i) => {
              const pr = progress[q.slug]
              return (
                <button key={q.id} className="list-row" data-testid="cq-item" onClick={() => setOpen(q)}>
                  <span className={`list-icon ${pr ? 'done' : ''}`}>{pr ? <CheckCircle2 size={18} /> : num(lang, i + 1)}</span>
                  <span className="list-text">
                    <b>{bn ? `অধ্যায় ${num(lang, q.chapter_no)}` : `Chapter ${q.chapter_no}`} · {q.parts.length === 3 ? (bn ? 'গণিত সৃজনশীল' : 'Math CQ') : (bn ? 'সৃজনশীল' : 'CQ')}</b>
                    <small className="clamp-2">{q.stem_bn}</small>
                    {pr && <small className="ok-text">{bn ? `সেরা: ${fmtMarks(pr.best, true)}/${num(lang, pr.max)}` : `Best: ${fmtMarks(pr.best, false)}/${pr.max}`}</small>}
                  </span>
                  <ChevronRight size={18} aria-hidden />
                </button>)
            })}
            {list.length === 0 && <p className="ai-hint">{bn ? 'এই বিষয়ে প্রশ্ন শিগগিরই আসছে।' : 'Questions for this subject are coming soon.'}</p>}
          </div>
          <p className="ai-hint">{bn ? `মোট ${num(lang, bank.length)}টি প্রশ্ন · নতুন প্রশ্ন শিক্ষক যাচাইয়ের পর যোগ হয়।` : `${bank.length} questions · new ones are added after teacher review.`}</p>
        </>
      )}
    </section>
  )
}

function CqSession({ bn, lang, q, online, userId, onSignIn, onBack, onScore }: {
  bn: boolean; lang: 'bn' | 'en'; q: CreativeQuestion; online: boolean; userId: string | null
  onSignIn: () => void; onBack: () => void; onScore: (got: number, max: number) => void
}) {
  const [ticks, setTicks] = useState<Record<string, boolean[]>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const counts = Object.fromEntries(q.parts.map(p => [p.label, (ticks[p.label] ?? []).filter(Boolean).length]))
  const { got, max } = questionScore(q, counts)
  const allRevealed = q.parts.every(p => revealed[p.label])

  useEffect(() => { if (allRevealed) onScore(got, max) }, [allRevealed, got, max]) // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setTicks({}); setRevealed({}) }
  return (
    <section className="section-block cq-session" data-testid="cq-session">
      <button className="back-link" onClick={onBack}><ArrowLeft size={16} />{bn ? 'সব প্রশ্ন' : 'All questions'}</button>
      <div className="cq-stem">
        <span className="badge">{bn ? `অধ্যায় ${num(lang, q.chapter_no)} · উদ্দীপক` : `Chapter ${q.chapter_no} · Stimulus`}</span>
        <p>{q.stem_bn}</p>
      </div>
      {q.parts.map(p => (
        <CqPartCard key={p.label} bn={bn} lang={lang} q={q} part={p} online={online} userId={userId} onSignIn={onSignIn}
          revealed={!!revealed[p.label]} onReveal={() => setRevealed(r => ({ ...r, [p.label]: true }))}
          ticks={ticks[p.label] ?? p.points_bn.map(() => false)}
          onTick={i => setTicks(t => { const cur = [...(t[p.label] ?? p.points_bn.map(() => false))]; cur[i] = !cur[i]; return { ...t, [p.label]: cur } })} />
      ))}
      <div className="cq-total" role="status">
        <div><b>{bn ? 'আনুমানিক নম্বর' : 'Estimated marks'}</b>
          <small>{allRevealed ? (bn ? 'বোর্ডের পরীক্ষকের নম্বর আলাদা হতে পারে' : 'A board examiner may mark differently') : (bn ? 'সব অংশের পয়েন্ট খুললে চূড়ান্ত হবে' : 'Reveal every part to finish')}</small></div>
        <strong>{fmtMarks(got, bn)}<small>/{num(lang, max)}</small></strong>
        <button className="icon-btn" onClick={reset} aria-label={bn ? 'আবার শুরু' : 'Restart'}><RotateCcw size={18} /></button>
      </div>
      {q.source_note && <p className="ai-hint">{q.source_note}</p>}
    </section>
  )
}

function CqPartCard({ bn, lang, q, part, online, userId, onSignIn, revealed, onReveal, ticks, onTick }: {
  bn: boolean; lang: 'bn' | 'en'; q: CreativeQuestion; part: CqPart; online: boolean; userId: string | null; onSignIn: () => void
  revealed: boolean; onReveal: () => void; ticks: boolean[]; onTick: (i: number) => void
}) {
  const [typing, setTyping] = useState(false)
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [err, setErr] = useState('')
  const score = partScore(part, ticks.filter(Boolean).length)

  const askAi = async () => {
    if (!userId) { onSignIn(); return }
    setBusy(true); setErr(''); setFeedback('')
    try {
      const r = await askAiTutor(buildMarkingPrompt(q, part, answer))
      setFeedback(r.answer)
    } catch (e) { setErr(friendlyError(e, lang)) } finally { setBusy(false) }
  }

  return (
    <div className="cq-part" data-testid={`cq-part-${part.label}`}>
      <div className="cq-part-head">
        <span className="cq-label">{part.label}</span>
        <p>{part.prompt_bn}</p>
        <span className="badge">{bn ? `${num(lang, part.marks)} নম্বর` : `${part.marks} mark${part.marks > 1 ? 's' : ''}`}</span>
      </div>
      {part.level_bn && <small className="cq-level">{part.level_bn}</small>}
      {!typing && !revealed && (
        <div className="btn-row">
          <button className="btn primary" onClick={onReveal} data-testid="cq-reveal"><Eye size={16} />{bn ? 'খাতায় লিখেছি — পয়েন্ট দেখাও' : 'Done on paper — show points'}</button>
          <button className="btn ghost" onClick={() => setTyping(true)}><PenLine size={16} />{bn ? 'এখানে লিখব' : 'Type here'}</button>
        </div>)}
      {typing && (
        <div className="cq-typing">
          <textarea value={answer} onChange={e => setAnswer(e.target.value)} rows={4} maxLength={1500}
            placeholder={bn ? 'তোমার উত্তর লেখো…' : 'Write your answer…'} aria-label={bn ? 'উত্তর' : 'Answer'} />
          <div className="btn-row">
            {!revealed && <button className="btn primary" onClick={onReveal}><Eye size={16} />{bn ? 'পয়েন্ট দেখাও' : 'Show points'}</button>}
            <button className="btn ghost" disabled={busy || answer.trim().length < 10 || !online} onClick={() => void askAi()}>
              {busy ? <span className="spinner" aria-hidden /> : <Bot size={16} />}{bn ? 'AI দিয়ে যাচাই' : 'AI feedback'}
            </button>
          </div>
          {!online && <small className="ai-hint">{bn ? 'AI যাচাইয়ের জন্য নেট লাগবে; পয়েন্ট মিলিয়ে নিজে যাচাই অফলাইনেও চলে।' : 'AI feedback needs internet; self-check works offline.'}</small>}
          {busy && <Skeleton lines={3} label={bn ? 'AI মূল্যায়ন করছে' : 'AI is marking'} />}
          {err && <p className="friendly-error" role="alert">{err}</p>}
          {feedback && <div className="ai-answer"><span className="badge"><Sparkles size={12} />{bn ? 'AI মতামত (অনুমান)' : 'AI feedback (estimate)'}</span><Markdown source={feedback} /></div>}
        </div>)}
      {revealed && (
        <div className="cq-points">
          <small>{bn ? 'তোমার উত্তরে যেগুলো আছে সেগুলোতে টিক দাও:' : 'Tick what your answer covered:'}</small>
          {part.points_bn.map((pt, i) => (
            <label key={i} className={`cq-point ${ticks[i] ? 'on' : ''}`}>
              <input type="checkbox" checked={!!ticks[i]} onChange={() => onTick(i)} />
              <span className="custom-check"><CheckCircle2 size={18} /></span>
              <span>{pt}</span>
            </label>))}
          <div className="cq-part-score">{bn ? `এই অংশে: ${fmtMarks(score, true)}/${num(lang, part.marks)}` : `This part: ${fmtMarks(score, false)}/${part.marks}`}</div>
        </div>)}
    </div>
  )
}
