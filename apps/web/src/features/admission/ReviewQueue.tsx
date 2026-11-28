/**
 * Teacher/admin review queue for AI-drafted admission MCQs. Nothing the
 * autopilot generates reaches students until a human approves it here; the
 * server re-validates any edited payload (private.mcq_payload_problem).
 */
import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { bnDigits } from '../dibashala/sscPlan'
import { SUBJECT } from './logic'

type Payload = { prompt_bn: string; prompt_en?: string | null; options: string[]; correct_index: number; explanation_bn: string }
type Draft = { id: string; subject: string; payload: Payload; generator_model: string | null; verifier_model: string | null; created_at: string }

export function ReviewQueue({ bn }: { bn: boolean }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error: e } = await supabase.rpc('list_content_drafts', { p_status: 'pending_review', p_limit: 50 })
    if (e) setError(e.message); else setDrafts(data as Draft[])
  }, [])
  useEffect(() => { void load() }, [load])

  if (error) return <p className="dib-error">{error}</p>
  if (!drafts) return <p className="ai-hint">{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p>
  if (drafts.length === 0) return <p className="ai-hint">{bn ? 'রিভিউয়ের জন্য কোনো খসড়া নেই।' : 'No drafts waiting for review.'}</p>
  return (
    <>
      <p className="ai-hint">{bn
        ? `${bnDigits(drafts.length)}টি AI খসড়া। দুটি আলাদা মডেল-কল একই উত্তরে একমত হয়েছে, তবুও নিজে সমাধান করে তবেই অনুমোদন দাও।`
        : `${drafts.length} AI drafts. Two separate model calls agreed on each answer — still, solve it yourself before approving.`}</p>
      {drafts.map(d => <DraftCard key={d.id} bn={bn} draft={d} onDone={id => setDrafts(x => (x ?? []).filter(y => y.id !== id))} />)}
    </>
  )
}

function DraftCard({ bn, draft, onDone }: { bn: boolean; draft: Draft; onDone: (id: string) => void }) {
  const [p, setP] = useState<Payload>(draft.payload)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const edited = JSON.stringify(p) !== JSON.stringify(draft.payload)

  const decide = async (approve: boolean) => {
    if (!supabase) return
    if (!approve && note.trim().length < 3) { setError(bn ? 'বাতিলের কারণ লেখো।' : 'Write a reason for rejecting.'); return }
    setBusy(true); setError('')
    const { error: e } = await supabase.rpc('review_content_draft', {
      p_id: draft.id, p_approve: approve, p_note: note.trim() || null, p_payload: approve && edited ? p : null,
    })
    setBusy(false)
    if (e) setError(e.message); else onDone(draft.id)
  }

  return (
    <div className="dib-drill adm-draft" data-testid="adm-draft">
      <small>{SUBJECT[draft.subject]?.[bn ? 0 : 1] ?? draft.subject} · {draft.generator_model ?? '?'} → {draft.verifier_model ?? '?'}</small>
      <textarea className="adm-edit" value={p.prompt_bn} onChange={e => setP({ ...p, prompt_bn: e.target.value })} rows={2} aria-label="prompt" />
      <div className="adm-options">
        {p.options.map((o, i) => (
          <label key={i} className={p.correct_index === i ? 'chosen' : ''}>
            <input type="radio" name={`ans-${draft.id}`} checked={p.correct_index === i} onChange={() => setP({ ...p, correct_index: i })} />
            <input value={o} onChange={e => setP({ ...p, options: p.options.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={`option ${i + 1}`} />
          </label>))}
      </div>
      <textarea className="adm-edit" value={p.explanation_bn} onChange={e => setP({ ...p, explanation_bn: e.target.value })} rows={2} aria-label="explanation" />
      <input className="adm-edit" value={note} onChange={e => setNote(e.target.value)} placeholder={bn ? 'নোট (বাতিলে আবশ্যক)' : 'Note (required to reject)'} maxLength={500} />
      {error && <p className="dib-error">{error}</p>}
      <div className="dib-row">
        <button disabled={busy} onClick={() => void decide(true)} className="adm-primary">{busy ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}{edited ? (bn ? 'সংশোধনসহ অনুমোদন' : 'Approve with edits') : (bn ? 'অনুমোদন' : 'Approve')}</button>
        <button disabled={busy} onClick={() => void decide(false)}><XCircle size={14} />{bn ? 'বাতিল' : 'Reject'}</button>
      </div>
    </div>
  )
}
