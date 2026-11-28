/**
 * University admission prep (lazy chunk).
 *   Exams    : official/last-cycle facts per exam, countdown, GPA eligibility
 *   Mock     : timed, negative-marked MCQ mock; keys stay on the server
 *   Progress : per-exam best/average and per-subject accuracy
 *   Strategy : the maths of guessing under negative marking
 *   Review   : teacher/admin queue for AI drafts (shown only to reviewers)
 * Every exam fact carries its source URLs and "verified on" date; the client
 * never invents rules.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, CalendarDays, CheckCircle2, ClipboardCheck, ExternalLink, Loader2, Play, Send, Target, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { bnDigits, daysUntil } from '../dibashala/sscPlan'
import { friendlyError } from '../../lib/i18n'
import { Skeleton } from '../../components/Skeleton'
import { SUBJECT, answersKey, checkEligibility, clock, gpaMarks, guessValue, parseGpa, percent, type GpaRule, type MockResult } from './logic'
import { ReviewQueue } from './ReviewQueue'
import '../dibashala/dibashala.css'

type Props = { lang: 'bn' | 'en'; userId: string | null; online: boolean; onSignIn: () => void }
type Tab = 'exams' | 'mock' | 'progress' | 'strategy' | 'review'
export type Exam = {
  code: string; name_bn: string; name_en: string; session: string; fact_status: 'official' | 'last_cycle'
  exam_date: string | null; exam_time: string | null; mcq_count: number; mcq_minutes: number; negative_mark: number
  has_written: boolean; pass_rule_bn: string; gpa_rule: GpaRule; merit_bn: string; sections: { subject: string; count: number }[]
  source_urls: string[]; verified_on: string
}
type Question = { id: string; subject: string; prompt_bn: string; prompt_en: string | null; options: string[] }
type Started = { attempt_id: string; exam_code: string; seconds_allowed: number; seconds_left: number; negative_mark: number; questions: Question[] }
type Graded = MockResult & { attempt_id: string; late: boolean; xp_awarded: number; review: { id: string; chosen: number | null; correct_index: number; explanation_bn: string }[] }
type Stats = { exams: { exam_code: string; attempts: number; best_pct: number; avg_pct: number }[]; subjects: { subject: string; correct: number; wrong: number; skipped: number; accuracy_pct: number | null }[] }

const num = (bn: boolean, n: number | string) => (bn ? bnDigits(n) : String(n))

function rpcError(e: { message?: string } | null, bn: boolean): string {
  const m = e?.message ?? ''
  if (m.includes('daily_mock_limit')) return bn ? 'আজ ২০টি মক শুরু করা হয়ে গেছে — কাল আবার চেষ্টা করো।' : 'You started 20 mocks today — try again tomorrow.'
  if (m.includes('not_enough_questions')) return bn ? 'এই পরীক্ষার জন্য এখনো যথেষ্ট প্রশ্ন নেই।' : 'Not enough questions for this exam yet.'
  if (m.includes('no MCQ')) return bn ? 'এই পরীক্ষায় এমসিকিউ নেই (শুধু লিখিত)।' : 'This exam has no MCQ section (written only).'
  if (m.includes('sign in')) return bn ? 'সাইন ইন করো।' : 'Please sign in.'
  return friendlyError(e, bn)
}

export default function AdmissionHub(props: Props) {
  const bn = props.lang === 'bn'
  const [tab, setTab] = useState<Tab>('exams')
  const [exams, setExams] = useState<Exam[] | null>(null)
  const [error, setError] = useState('')
  const [reviewer, setReviewer] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let off = false
    void supabase.from('admission_exams').select('*').order('sort').then(({ data, error: e }) => {
      if (off) return
      if (e) setError(rpcError(e, bn)); else setExams(data as Exam[])
    })
    return () => { off = true }
  }, [props.online, bn])

  // The review tab exists only for teachers/admins: the RPC itself enforces it.
  useEffect(() => {
    if (!supabase || !props.userId) { setReviewer(false); return }
    let off = false
    void supabase.rpc('list_content_drafts', { p_status: 'pending_review', p_limit: 1 }).then(({ error: e }) => { if (!off) setReviewer(!e) })
    return () => { off = true }
  }, [props.userId])

  const tabs: { id: Tab; bn: string; en: string; icon: typeof Target }[] = [
    { id: 'exams', bn: 'পরীক্ষা ও যোগ্যতা', en: 'Exams & eligibility', icon: CalendarDays },
    { id: 'mock', bn: 'মক টেস্ট', en: 'Mock test', icon: Play },
    { id: 'progress', bn: 'অগ্রগতি', en: 'Progress', icon: BarChart3 },
    { id: 'strategy', bn: 'কৌশল', en: 'Strategy', icon: Target },
    ...(reviewer ? [{ id: 'review' as Tab, bn: 'রিভিউ', en: 'Review', icon: ClipboardCheck }] : []),
  ]

  return (
    <section className="section-block dib">
      <div className="section-heading"><div>
        <h2>{bn ? 'বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি' : 'University admission prep'}</h2>
        <p>{bn
          ? 'এইচএসসি শিক্ষার্থীদের জন্য এখনই; SSC ২০২৭ শিক্ষার্থীরা ২০২৯ সালের ভর্তি পরীক্ষার জন্য আগে থেকে ভিত্তি গড়ো। সব তথ্য উৎসসহ।'
          : 'For HSC students now; SSC 2027 students can build the foundation for their 2029 admission tests. Every fact is sourced.'}</p>
      </div></div>
      <div className="dib-tabs" role="tablist">
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} data-testid={`adm-tab-${t.id}`} onClick={() => setTab(t.id)}>
            <t.icon size={15} />{bn ? t.bn : t.en}
          </button>))}
      </div>
      {error && <p className="dib-error">{error}</p>}
      {!exams && !error && (props.online ? <Skeleton lines={4} card label={bn ? 'লোড হচ্ছে' : 'Loading'} /> : <p className="ai-hint">{bn ? 'ভর্তি তথ্য দেখতে অনলাইনে এসো।' : 'Go online to load admission info.'}</p>)}
      {exams && tab === 'exams' && <ExamsTab bn={bn} exams={exams} />}
      {exams && tab === 'mock' && <MockTab bn={bn} exams={exams} {...props} />}
      {tab === 'progress' && <ProgressTab bn={bn} exams={exams ?? []} {...props} />}
      {tab === 'strategy' && <StrategyTab bn={bn} />}
      {tab === 'review' && reviewer && <ReviewQueue bn={bn} />}
    </section>
  )
}

function ExamsTab({ bn, exams }: { bn: boolean; exams: Exam[] }) {
  const [ssc, setSsc] = useState('')
  const [hsc, setHsc] = useState('')
  const s = parseGpa(ssc), h = parseGpa(hsc)
  const now = new Date()
  return (
    <>
      <div className="dib-drill">
        <b>{bn ? 'জিপিএ দিয়ে যোগ্যতা যাচাই' : 'Check eligibility with your GPA'}</b>
        <div className="dib-row">
          <label>SSC <input className="adm-gpa" inputMode="decimal" value={ssc} onChange={e => setSsc(e.target.value)} placeholder="5.00" aria-label="SSC GPA" /></label>
          <label>HSC <input className="adm-gpa" inputMode="decimal" value={hsc} onChange={e => setHsc(e.target.value)} placeholder="5.00" aria-label="HSC GPA" /></label>
        </div>
        {(ssc && s === null) || (hsc && h === null) ? <p className="dib-error">{bn ? 'জিপিএ ০.০০ থেকে ৫.০০ এর মধ্যে দাও (যেমন ৪.৮৩)।' : 'Enter a GPA from 0.00 to 5.00 (e.g. 4.83).'}</p> : null}
      </div>
      <div className="dib-grid adm-exams">
        {exams.map(x => {
          const elig = checkEligibility(x.gpa_rule, s, h)
          const marks = s !== null && h !== null ? gpaMarks(x.code, s, h) : null
          const days = x.exam_date ? daysUntil(x.exam_date, now) : null
          return (
            <article key={x.code} className="dib-card static" data-testid={`adm-exam-${x.code}`}>
              <b>{bn ? x.name_bn : x.name_en}</b>
              <small>{x.fact_status === 'official'
                ? (bn ? `${bnDigits(x.session)} — অফিসিয়াল সার্কুলার` : `${x.session} — official circular`)
                : (bn ? 'গত বছরের নিয়ম — নতুন সার্কুলার এখনো আসেনি' : "Last cycle's rules — new circular not out yet")}</small>
              <span className="adm-when">
                {x.exam_date
                  ? (days !== null && days >= 0
                    ? (bn ? `${bnDigits(x.exam_date)}${x.exam_time ? `, ${bnDigits(x.exam_time.slice(0, 5))}` : ''} · আর ${bnDigits(days)} দিন` : `${x.exam_date}${x.exam_time ? `, ${x.exam_time.slice(0, 5)}` : ''} · ${days} days left`)
                    : (bn ? `${bnDigits(x.exam_date)} — অনুষ্ঠিত হয়েছে` : `${x.exam_date} — already held`))
                  : (bn ? 'তারিখ এখনো ঘোষণা হয়নি' : 'Date not announced yet')}
                {x.exam_date && !x.exam_time && (bn ? ' · সময় ঘোষণা হয়নি' : ' · time not announced')}
              </span>
              <span>{x.mcq_count > 0
                ? (bn ? `এমসিকিউ ${bnDigits(x.mcq_count)}টি · ${bnDigits(x.mcq_minutes)} মিনিট · ভুলে −${bnDigits(x.negative_mark)}` : `${x.mcq_count} MCQs · ${x.mcq_minutes} min · −${x.negative_mark} per wrong`)
                : (bn ? 'শুধু লিখিত পরীক্ষা' : 'Written exam only')}{x.has_written && x.mcq_count > 0 ? (bn ? ' + লিখিত' : ' + written') : ''}</span>
              {x.sections.length > 0 && <small>{x.sections.map(sec => `${SUBJECT[sec.subject]?.[bn ? 0 : 1] ?? sec.subject} ${num(bn, sec.count)}`).join(' · ')}</small>}
              <p className="adm-rule">{x.pass_rule_bn}</p>
              <p className="adm-rule">{x.merit_bn}</p>
              <p className="adm-rule">{x.gpa_rule.note_bn}</p>
              {elig.status === 'eligible' && <p className="dib-award adm-flat"><CheckCircle2 size={14} /> {bn ? `যোগ্য (মোট ${bnDigits(elig.combined.toFixed(2))})` : `Eligible (combined ${elig.combined.toFixed(2)})`}{marks ? (bn ? ` · জিপিএ নম্বর ${bnDigits(marks.marks)}/${bnDigits(marks.outOf)}` : ` · GPA marks ${marks.marks}/${marks.outOf}`) : ''}</p>}
              {elig.status === 'not_eligible' && <p className="dib-error adm-flat"><XCircle size={14} /> {bn ? 'যোগ্য নও: ' : 'Not eligible: '}{elig.reasons.map(r => r === 'combined' ? (bn ? 'মোট জিপিএ কম' : 'combined GPA too low') : r === 'ssc' ? (bn ? 'এসএসসি জিপিএ কম' : 'SSC GPA too low') : (bn ? 'এইচএসসি জিপিএ কম' : 'HSC GPA too low')).join(', ')}</p>}
              {elig.status === 'check_circular' && s !== null && h !== null && <p className="ai-hint">{bn ? 'এখানে বিষয়ভিত্তিক শর্ত আছে — সার্কুলার দেখো।' : 'Subject-wise requirements apply — check the circular.'}</p>}
              <small>{bn ? `যাচাই: ${bnDigits(x.verified_on)}` : `Verified ${x.verified_on}`} · {x.source_urls.map((u, i) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="text-link">{bn ? `উৎস ${bnDigits(i + 1)}` : `Source ${i + 1}`}<ExternalLink size={11} /></a>))}</small>
            </article>)
        })}
      </div>
      <p className="ai-hint">{bn ? 'নিয়ম প্রতি বছর বদলায়। আবেদন করার আগে অবশ্যই অফিসিয়াল সার্কুলার মিলিয়ে নাও।' : 'Rules change every year. Always confirm with the official circular before applying.'}</p>
    </>
  )
}

function MockTab({ bn, exams, userId, online, onSignIn }: { bn: boolean; exams: Exam[] } & Props) {
  const mcqExams = exams.filter(x => x.mcq_count > 0)
  const [code, setCode] = useState(mcqExams[0]?.code ?? '')
  const [size, setSize] = useState(20)
  const [mock, setMock] = useState<Started | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Graded | null>(null)
  const deadline = useRef(0)
  const submitting = useRef(false)
  const autoTried = useRef('')

  const submit = useCallback(async (m: Started, a: Record<string, number>) => {
    if (!supabase || submitting.current) return
    submitting.current = true; setBusy(true); setError('')
    try {
      const { data, error: e } = await supabase.rpc('submit_admission_mock', { p_attempt_id: m.attempt_id, p_answers: a })
      if (e) { setError(rpcError(e, bn)); return }   // answers stay saved locally; the learner can retry
      setResult(data as Graded); setMock(null)
      try { localStorage.removeItem(answersKey(m.attempt_id)) } catch { /* storage unavailable */ }
    } finally { submitting.current = false; setBusy(false) }
  }, [bn])

  // Countdown from a fixed wall-clock deadline (immune to tab throttling).
  useEffect(() => {
    if (!mock) return
    const tick = () => {
      const s = Math.max(0, Math.round((deadline.current - Date.now()) / 1000))
      setLeft(s)
      // Auto-submit once at zero; if that fails (offline) the learner retries by hand.
      if (s === 0 && autoTried.current !== mock.attempt_id) { autoTried.current = mock.attempt_id; void submit(mock, answers) }
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [mock, answers, submit])

  const start = async () => {
    if (!userId) { onSignIn(); return }
    if (!supabase) return
    setBusy(true); setError(''); setResult(null)
    const { data, error: e } = await supabase.rpc('start_admission_mock', { p_exam_code: code, p_size: size })
    setBusy(false)
    if (e) { setError(rpcError(e, bn)); return }
    const m = data as Started
    let saved: Record<string, number> = {}
    try { saved = JSON.parse(localStorage.getItem(answersKey(m.attempt_id)) ?? '{}') } catch { /* corrupt or unavailable */ }
    deadline.current = Date.now() + m.seconds_left * 1000
    setAnswers(saved); setMock(m)
  }

  const choose = (qid: string, i: number) => {
    if (!mock) return
    const next = { ...answers }
    if (next[qid] === i) delete next[qid]; else next[qid] = i   // tap again to clear (skipping is often right)
    setAnswers(next)
    try { localStorage.setItem(answersKey(mock.attempt_id), JSON.stringify(next)) } catch { /* storage full */ }
  }

  if (mock) {
    const done = Object.keys(answers).length
    return (
      <div className="adm-mock" data-testid="adm-mock">
        <div className="adm-bar">
          <b className={left < 60 ? 'adm-late' : ''}>{bn ? bnDigits(clock(left)) : clock(left)}</b>
          <span>{bn ? `উত্তর ${bnDigits(done)}/${bnDigits(mock.questions.length)}` : `Answered ${done}/${mock.questions.length}`}</span>
          <button disabled={busy || !online} onClick={() => void submit(mock, answers)} data-testid="adm-submit">
            {busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />}{bn ? 'জমা দাও' : 'Submit'}
          </button>
        </div>
        {error && <p className="dib-error">{error}</p>}
        {!online && <p className="dib-error">{bn ? 'অফলাইন — উত্তর এই ফোনে সংরক্ষিত আছে, অনলাইনে এসে জমা দাও।' : 'Offline — answers are saved on this device; submit when back online.'}</p>}
        <ol className="adm-qs">
          {mock.questions.map(q => (
            <li key={q.id} className="dib-drill">
              <small>{SUBJECT[q.subject]?.[bn ? 0 : 1] ?? q.subject}</small>
              <p className="dib-target adm-prompt">{bn || !q.prompt_en ? q.prompt_bn : q.prompt_en}</p>
              <div className="adm-options" role="radiogroup">
                {q.options.map((o, i) => (
                  <button key={i} role="radio" aria-checked={answers[q.id] === i} className={answers[q.id] === i ? 'chosen' : ''} onClick={() => choose(q.id, i)}>
                    <span>{bn ? 'কখগঘ'[i] : 'ABCD'[i]}</span>{o}
                  </button>))}
              </div>
            </li>))}
        </ol>
      </div>
    )
  }

  return (
    <>
      <div className="dib-drill">
        <b>{bn ? 'সময় ধরে মক টেস্ট' : 'Timed mock test'}</b>
        <p className="dib-bn">{bn ? 'আসল পরীক্ষার বিষয়-অনুপাত, সময় ও নেগেটিভ মার্কিং। প্রশ্নের উত্তর জমা দেওয়ার আগে সার্ভার থেকে আসে না।' : 'Real subject mix, timing and negative marking. Answer keys never reach your phone before you submit.'}</p>
        <div className="dib-row">
          <select value={code} onChange={e => setCode(e.target.value)} aria-label={bn ? 'পরীক্ষা' : 'Exam'} className="adm-select">
            {mcqExams.map(x => <option key={x.code} value={x.code}>{bn ? x.name_bn : x.name_en}</option>)}
          </select>
          <select value={size} onChange={e => setSize(Number(e.target.value))} aria-label={bn ? 'প্রশ্ন সংখ্যা' : 'Questions'} className="adm-select">
            {[10, 20, 30].map(n => <option key={n} value={n}>{bn ? `${bnDigits(n)}টি প্রশ্ন` : `${n} questions`}</option>)}
          </select>
          <button className="adm-primary" disabled={busy || !online || !code} onClick={() => void start()} data-testid="adm-start">
            {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />}{userId ? (bn ? 'শুরু করো' : 'Start') : (bn ? 'সাইন ইন করে শুরু করো' : 'Sign in to start')}
          </button>
        </div>
        <small>{bn ? 'সময়মতো জমা, অন্তত ১০টি প্রশ্ন ও ৪০% স্কোরে XP পাবে (দিনে ৩টি মক পর্যন্ত)।' : 'Earn XP for on-time mocks with ≥10 questions and ≥40% (up to 3 mocks a day).'}</small>
      </div>
      {error && <p className="dib-error">{error}</p>}
      {result && <MockResultView bn={bn} result={result} />}
    </>
  )
}

function MockResultView({ bn, result }: { bn: boolean; result: Graded }) {
  const pct = percent(result)
  return (
    <div className="dib-answer" data-testid="adm-result">
      <b>{bn ? `স্কোর ${bnDigits(result.score)}/${bnDigits(result.max_score)} (${bnDigits(pct)}%)` : `Score ${result.score}/${result.max_score} (${pct}%)`}</b>
      <p>{bn ? `সঠিক ${bnDigits(result.correct)} · ভুল ${bnDigits(result.wrong)} · বাদ ${bnDigits(result.skipped)}` : `Correct ${result.correct} · Wrong ${result.wrong} · Skipped ${result.skipped}`}
        {result.xp_awarded > 0 ? (bn ? ` · +${bnDigits(result.xp_awarded)} XP` : ` · +${result.xp_awarded} XP`) : ''}
        {result.late ? (bn ? ' · সময় শেষে জমা (XP নেই)' : ' · submitted late (no XP)') : ''}</p>
      <ol className="adm-review">
        {result.review.map((r, i) => (
          <li key={r.id} className={r.chosen === null ? 'skip' : r.chosen === r.correct_index ? 'ok' : 'bad'}>
            {bn ? `প্রশ্ন ${bnDigits(i + 1)}: ` : `Q${i + 1}: `}
            {r.chosen === null ? (bn ? 'বাদ' : 'skipped') : r.chosen === r.correct_index ? (bn ? 'সঠিক' : 'correct') : (bn ? `ভুল (সঠিক: ${'কখগঘ'[r.correct_index]})` : `wrong (answer: ${'ABCD'[r.correct_index]})`)}
            <small>{r.explanation_bn}</small>
          </li>))}
      </ol>
    </div>
  )
}

function ProgressTab({ bn, exams, userId, online, onSignIn }: { bn: boolean; exams: Exam[] } & Props) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!supabase || !userId || !online) return
    void supabase.rpc('my_admission_stats').then(({ data, error: e }) => { if (e) setError(rpcError(e, bn)); else setStats(data as Stats) })
  }, [userId, online, bn])
  if (!userId) return <button className="dib-mic big" onClick={onSignIn}>{bn ? 'অগ্রগতি দেখতে সাইন ইন করো' : 'Sign in to see your progress'}</button>
  if (error) return <p className="dib-error">{error}</p>
  if (!stats) return <Skeleton lines={4} label={bn ? 'লোড হচ্ছে' : 'Loading'} />
  if (stats.exams.length === 0) return <p className="ai-hint">{bn ? 'এখনো কোনো মক দাওনি। মক টেস্ট ট্যাব থেকে শুরু করো।' : 'No mocks yet. Start one from the Mock test tab.'}</p>
  const name = (c: string) => { const x = exams.find(e => e.code === c); return x ? (bn ? x.name_bn : x.name_en) : c }
  const weakest = [...stats.subjects].filter(s => s.accuracy_pct !== null).sort((a, b) => (a.accuracy_pct ?? 0) - (b.accuracy_pct ?? 0))[0]
  return (
    <>
      <div className="dib-count">
        {stats.exams.map(e => (
          <div key={e.exam_code}><small>{name(e.exam_code)}</small><strong>{num(bn, e.best_pct)}%</strong>
            <small>{bn ? `সেরা · গড় ${bnDigits(e.avg_pct)}% · ${bnDigits(e.attempts)}টি মক` : `best · avg ${e.avg_pct}% · ${e.attempts} mocks`}</small></div>))}
      </div>
      <h3>{bn ? 'বিষয়ভিত্তিক নির্ভুলতা' : 'Accuracy by subject'}</h3>
      <div className="adm-bars">
        {stats.subjects.map(s => (
          <div key={s.subject}>
            <span>{SUBJECT[s.subject]?.[bn ? 0 : 1] ?? s.subject}</span>
            <div className="adm-track"><i style={{ width: `${Math.max(0, Math.min(100, s.accuracy_pct ?? 0))}%` }} /></div>
            <small>{s.accuracy_pct === null ? '—' : `${num(bn, s.accuracy_pct)}%`} · {bn ? `বাদ ${bnDigits(s.skipped)}` : `${s.skipped} skipped`}</small>
          </div>))}
      </div>
      {weakest && <p className="ai-hint">{bn ? `সবচেয়ে বেশি মনোযোগ দাও: ${SUBJECT[weakest.subject]?.[0] ?? weakest.subject}।` : `Focus next on: ${SUBJECT[weakest.subject]?.[1] ?? weakest.subject}.`}</p>}
    </>
  )
}

function StrategyTab({ bn }: { bn: boolean }) {
  const rows = [0, 1, 2].map(k => ({ k, v: guessValue(0.25, k) }))
  return (
    <div className="dib-drill">
      <b>{bn ? '−০.২৫ নেগেটিভ মার্কিংয়ে আন্দাজ করবে কি?' : 'Should you guess with −0.25 negative marking?'}</b>
      <table className="adm-table">
        <thead><tr><th>{bn ? 'বাদ দিতে পেরেছ' : 'Options ruled out'}</th><th>{bn ? 'প্রতি প্রশ্নে প্রত্যাশিত নম্বর' : 'Expected marks per question'}</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.k}><td>{num(bn, r.k)}</td><td>{bn ? `+${bnDigits(r.v.toFixed(3))}` : `+${r.v.toFixed(3)}`}</td></tr>)}</tbody>
      </table>
      <p className="dib-bn">{bn
        ? 'অন্ধ আন্দাজে গড়ে মাত্র +০.০৬ নম্বর, কিন্তু ঝুঁকি অনেক। একটি অপশন নিশ্চিতভাবে বাদ দিতে পারলে আন্দাজ লাভজনক (+০.১৭), দুটি বাদ দিলে আরও ভালো (+০.৩৮)। সময় কম থাকলে আগে নিশ্চিত প্রশ্নগুলো করো।'
        : 'A blind guess averages only +0.06 marks but is risky. If you can surely rule out one option, guessing pays (+0.17); two, even more (+0.38). When time is short, answer the sure ones first.'}</p>
      <p className="ai-hint">{bn ? 'পাস নম্বর থাকলে (যেমন ঢাবিতে এমসিকিউ-এ ২৪/৬০) বেশি ভুল তোমাকে পাস নম্বরের নিচে নামাতে পারে।' : 'Where a pass mark applies (e.g. DU needs 24/60 in MCQ), too many wrong answers can pull you below it.'}</p>
    </div>
  )
}
