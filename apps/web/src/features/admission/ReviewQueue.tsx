/**
 * Teacher/admin review queue for AI-drafted admission MCQs.
 *
 * Frictionless by design:
 *   • one tap to approve; reject = one tap on a reason chip (note optional)
 *   • the card leaves immediately and the decision is sent after a 5-second
 *     undo window (approval publishes to students and cannot be reverted on
 *     the server, so "undo" must happen BEFORE the RPC — never after)
 *   • pending decisions are flushed immediately if the screen is closed
 *   • editing is collapsed by default; the correct option is highlighted
 * Nothing the autopilot generates reaches students until a human approves it;
 * the server re-validates edited payloads (private.mcq_payload_problem) and
 * enforces the teacher/admin role (private.has_role).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronDown, Pencil, RotateCcw, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { friendlyError, num } from '../../lib/i18n'
import { Skeleton } from '../../components/Skeleton'
import { SUBJECT } from './logic'

type Payload = { prompt_bn: string; prompt_en?: string | null; options: string[]; correct_index: number; explanation_bn: string }
type Draft = { id: string; subject: string; payload: Payload; generator_model: string | null; verifier_model: string | null; created_at: string }
type Decision = { draft: Draft; approve: boolean; note: string | null; payload: Payload | null; timer: ReturnType<typeof setTimeout> }

export const UNDO_MS = 5000
export const REJECT_REASONS: { code: string; bn: string; en: string }[] = [
  { code: 'wrong_answer', bn: 'ভুল উত্তর', en: 'Wrong answer' },
  { code: 'unclear', bn: 'অস্পষ্ট', en: 'Unclear' },
  { code: 'off_syllabus', bn: 'সিলেবাসের বাইরে', en: 'Off syllabus' },
  { code: 'duplicate', bn: 'ডুপ্লিকেট', en: 'Duplicate' },
]
/** Stored review note: machine-readable reason code + the optional free text (≤500 chars). */
export function rejectNote(code: string, extra: string): string {
  const r = REJECT_REASONS.find(x => x.code === code)
  const base = r ? `${r.code}: ${r.bn}` : code
  const t = extra.replace(/\s+/g, ' ').trim()
  return (t ? `${base} — ${t}` : base).slice(0, 500)
}
const LETTERS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ']

export function ReviewQueue({ bn }: { bn: boolean }) {
  const lang = bn ? 'bn' : 'en'
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Decision | null>(null)
  const [done, setDone] = useState(0)
  const pendingRef = useRef<Decision | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    setError('')
    const { data, error: e } = await supabase.rpc('list_content_drafts', { p_status: 'pending_review', p_limit: 50 })
    if (e) setError(friendlyError(e, lang)); else setDrafts(data as Draft[])
  }, [lang])
  useEffect(() => { void load() }, [load])

  /** Send a decision to the server; on failure put the card back with a friendly message. */
  const commit = useCallback(async (d: Decision) => {
    if (pendingRef.current === d) { pendingRef.current = null; setPending(null) }
    if (!supabase) return
    const { error: e } = await supabase.rpc('review_content_draft', {
      p_id: d.draft.id, p_approve: d.approve, p_note: d.note, p_payload: d.payload,
    })
    if (e) {
      // "already reviewed" (another teacher got there first) is not a failure for this teacher.
      if (/already reviewed/i.test(e.message ?? '')) { setDone(n => n + 1); return }
      setDrafts(x => [d.draft, ...(x ?? []).filter(y => y.id !== d.draft.id)])
      setError(friendlyError(e, lang))
    } else setDone(n => n + 1)
  }, [lang])

  // Flush (never drop) a pending decision when the screen closes.
  useEffect(() => () => {
    const d = pendingRef.current
    if (d) { clearTimeout(d.timer); void commit(d) }
  }, [commit])

  const decide = (draft: Draft, approve: boolean, note: string | null, payload: Payload | null) => {
    // A new decision commits the previous one right away.
    const prev = pendingRef.current
    if (prev) { clearTimeout(prev.timer); void commit(prev) }
    setError('')
    setDrafts(x => (x ?? []).filter(y => y.id !== draft.id))
    const d: Decision = { draft, approve, note, payload, timer: setTimeout(() => { void commit(d) }, UNDO_MS) }
    pendingRef.current = d
    setPending(d)
  }

  const undo = () => {
    const d = pendingRef.current
    if (!d) return
    clearTimeout(d.timer)
    pendingRef.current = null
    setPending(null)
    setDrafts(x => [d.draft, ...(x ?? [])])
  }

  if (!drafts && !error) return <Skeleton lines={4} card label={bn ? 'লোড হচ্ছে' : 'Loading'} />
  return (
    <div className="rq" data-testid="review-queue">
      <p className="ai-hint">{bn
        ? `${num(lang, drafts?.length ?? 0)}টি AI খসড়া অপেক্ষায়${done ? ` · এই সেশনে ${num(lang, done)}টি শেষ` : ''}। দুটি আলাদা মডেল একমত হয়েছে, তবুও নিজে সমাধান করে তবেই অনুমোদন দাও।`
        : `${drafts?.length ?? 0} AI drafts waiting${done ? ` · ${done} done this session` : ''}. Two separate models agreed — still solve it yourself before approving.`}</p>
      {error && <p className="friendly-error" role="alert">{error} <button className="text-link" onClick={() => void load()}>{bn ? 'আবার চেষ্টা' : 'Retry'}</button></p>}
      {drafts && drafts.length === 0 && !pending && (
        <div className="empty-state"><CheckCircle2 size={26} /><strong>{bn ? 'সব খসড়া দেখা শেষ' : 'All caught up'}</strong>
          <span>{bn ? 'নতুন খসড়া প্রতিদিন স্বয়ংক্রিয়ভাবে আসে।' : 'New drafts arrive automatically every day.'}</span></div>)}
      {drafts?.map(d => <DraftCard key={d.id} bn={bn} draft={d} onDecide={decide} />)}
      {pending && (
        <div className="undo-bar" role="status" data-testid="rq-undo">
          <span>{pending.approve ? (bn ? 'অনুমোদিত' : 'Approved') : (bn ? 'বাতিল করা হয়েছে' : 'Rejected')}</span>
          <button onClick={undo}><RotateCcw size={15} />{bn ? 'ফিরিয়ে নাও' : 'Undo'}</button>
        </div>)}
    </div>
  )
}

function DraftCard({ bn, draft, onDecide }: { bn: boolean; draft: Draft; onDecide: (d: Draft, approve: boolean, note: string | null, payload: Payload | null) => void }) {
  const [p, setP] = useState<Payload>(draft.payload)
  const [editing, setEditing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [extra, setExtra] = useState('')
  const edited = JSON.stringify(p) !== JSON.stringify(draft.payload)
  const subject = SUBJECT[draft.subject]?.[bn ? 0 : 1] ?? draft.subject

  return (
    <article className="rq-card" data-testid="adm-draft">
      <header className="rq-meta"><span className="badge">{subject}</span><small>{draft.generator_model ?? '?'} → {draft.verifier_model ?? '?'}</small></header>
      {!editing ? (
        <>
          <p className="rq-prompt">{p.prompt_bn}</p>
          <ol className="rq-options">
            {p.options.map((o, i) => (
              <li key={i} className={i === p.correct_index ? 'correct' : ''}>
                <span className="rq-letter">{LETTERS[i] ?? i + 1}</span><span>{o}</span>
                {i === p.correct_index && <CheckCircle2 size={16} aria-label={bn ? 'সঠিক' : 'correct'} />}
              </li>))}
          </ol>
          <details className="rq-expl"><summary>{bn ? 'ব্যাখ্যা' : 'Explanation'}<ChevronDown size={14} /></summary><p>{p.explanation_bn}</p></details>
        </>
      ) : (
        <div className="rq-edit">
          <label>{bn ? 'প্রশ্ন' : 'Question'}<textarea value={p.prompt_bn} onChange={e => setP({ ...p, prompt_bn: e.target.value })} rows={3} /></label>
          {p.options.map((o, i) => (
            <label key={i} className={`rq-opt-edit ${p.correct_index === i ? 'correct' : ''}`}>
              <input type="radio" name={`ans-${draft.id}`} checked={p.correct_index === i} onChange={() => setP({ ...p, correct_index: i })} aria-label={bn ? `সঠিক: ${LETTERS[i]}` : `correct: ${i + 1}`} />
              <input value={o} onChange={e => setP({ ...p, options: p.options.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={bn ? `বিকল্প ${LETTERS[i]}` : `option ${i + 1}`} />
            </label>))}
          <label>{bn ? 'ব্যাখ্যা' : 'Explanation'}<textarea value={p.explanation_bn} onChange={e => setP({ ...p, explanation_bn: e.target.value })} rows={3} /></label>
          {edited && <button className="text-link" onClick={() => setP(draft.payload)}><RotateCcw size={14} />{bn ? 'সংশোধন বাতিল' : 'Discard edits'}</button>}
        </div>
      )}
      {rejecting ? (
        <div className="rq-reject">
          <small>{bn ? 'কারণ বেছে নাও (এক ট্যাপেই বাতিল):' : 'Pick a reason (one tap rejects):'}</small>
          <div className="chip-wrap">
            {REJECT_REASONS.map(r => (
              <button key={r.code} className="filter-chip danger" data-testid={`rq-reason-${r.code}`} onClick={() => onDecide(draft, false, rejectNote(r.code, extra), null)}>{bn ? r.bn : r.en}</button>))}
          </div>
          <input value={extra} onChange={e => setExtra(e.target.value)} maxLength={300} placeholder={bn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Extra note (optional)'} aria-label={bn ? 'নোট' : 'Note'} />
          <button className="text-link" onClick={() => setRejecting(false)}>{bn ? 'থাক' : 'Cancel'}</button>
        </div>
      ) : (
        <div className="rq-actions">
          <button className="btn primary" data-testid="rq-approve" onClick={() => onDecide(draft, true, null, edited ? p : null)}>
            <CheckCircle2 size={17} />{edited ? (bn ? 'সংশোধনসহ অনুমোদন' : 'Approve with edits') : (bn ? 'অনুমোদন' : 'Approve')}</button>
          <button className="btn ghost" data-testid="rq-reject" onClick={() => setRejecting(true)}><XCircle size={17} />{bn ? 'বাতিল' : 'Reject'}</button>
          <button className="icon-btn" onClick={() => setEditing(x => !x)} aria-pressed={editing} aria-label={bn ? 'সম্পাদনা' : 'Edit'}><Pencil size={16} /></button>
        </div>
      )}
    </article>
  )
}
