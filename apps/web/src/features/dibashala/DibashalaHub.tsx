/**
 * dibashala — free English practice hub.
 *   Speak  : AI speaking partner (on-device STT/TTS, ~1 KB text per turn)
 *   Ask    : instant English Q&A in Bangla
 *   Listen : offline listening, dictation and read-aloud drills (device TTS)
 *   SSC 2027 : countdown, marks blueprint, today's focus, grammar course
 * Lazy-loaded from App.tsx so the main bundle stays within budget.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarDays, CheckCircle2, Headphones, Keyboard, Loader2, MessageCircle, Mic, Send, Sparkles, Square, Volume2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Markdown } from '../../lib/markdown'
import { ASK_SUGGESTIONS, DRILLS, SCENARIOS, type Drill, type Scenario } from './content'
import { alignWords, scoreBand, type ScoreResult } from './scoring'
import { detectStt, listenOnce, speak, stopSpeaking, SttError, sttErrorMessage, ttsSupported, type SttEngine } from './speech'
import { askEnglish, completeSpeaking, errorMessage, speakTurn, type Correction, type SpeakingAward } from './api'
import { SSC_2027_SCHEDULE, bnDigits, daysUntil, nextPaper, phaseFor, todaysFocus, type BlueprintItem, type ExamPaper } from './sscPlan'
import './dibashala.css'

type Props = { lang: 'bn' | 'en'; userId: string | null; online: boolean; onSignIn: () => void; onOpenCourse: (slug: string) => void }
type Tab = 'speak' | 'ask' | 'listen' | 'ssc'

export default function DibashalaHub(props: Props) {
  const bn = props.lang === 'bn'
  const [tab, setTab] = useState<Tab>('speak')
  const tabs: { id: Tab; bn: string; en: string; icon: typeof Mic }[] = [
    { id: 'speak', bn: 'কথা বলো', en: 'Speak', icon: Mic },
    { id: 'ask', bn: 'প্রশ্ন করো', en: 'Ask', icon: MessageCircle },
    { id: 'listen', bn: 'শোনো', en: 'Listen', icon: Headphones },
    { id: 'ssc', bn: 'SSC ২০২৭', en: 'SSC 2027', icon: CalendarDays },
  ]
  return (
    <section className="section-block dib">
      <div className="section-heading"><div>
        <h2>dibashala — {bn ? 'ইংরেজি শেখো, পুরোপুরি বিনামূল্যে' : 'learn English, 100% free'}</h2>
        <p>{bn ? 'কথা বলা, শোনা আর SSC প্রস্তুতি — কোনো পেইড প্ল্যান নেই, কখনো হবেও না।' : 'Speaking, listening and SSC prep — no paid plan, ever.'}</p>
      </div></div>
      <div className="dib-tabs" role="tablist">
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} data-testid={`dib-tab-${t.id}`}
            className={tab === t.id ? 'active' : ''} onClick={() => { stopSpeaking(); setTab(t.id) }}>
            <t.icon size={16} /> {bn ? t.bn : t.en}
          </button>
        ))}
      </div>
      {tab === 'speak' && <SpeakTab {...props} />}
      {tab === 'ask' && <AskTab {...props} />}
      {tab === 'listen' && <ListenTab {...props} />}
      {tab === 'ssc' && <SscTab {...props} onPractiseDialogue={() => setTab('speak')} />}
    </section>
  )
}

function SignInGate({ bn, onSignIn, children }: { bn: boolean; onSignIn: () => void; children: string }) {
  return <div className="empty-state"><strong>{children}</strong><button onClick={onSignIn}>{bn ? 'সাইন ইন' : 'Sign in'}</button></div>
}

/** Mic button + typing fallback, shared by Speak and read-aloud. */
function useVoiceInput(bn: boolean) {
  const [engine, setEngine] = useState<SttEngine | null>(null)
  const [listening, setListening] = useState(false)
  const [partial, setPartial] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const abortRef = useRef<AbortController | null>(null)
  useEffect(() => { void detectStt().then(setEngine) }, [])
  useEffect(() => () => abortRef.current?.abort(), [])
  const listen = useCallback(async (): Promise<string | null> => {
    stopSpeaking()
    setVoiceError(''); setPartial(''); setListening(true)
    abortRef.current = new AbortController()
    try {
      return await listenOnce({ onPartial: setPartial, signal: abortRef.current.signal })
    } catch (e) {
      setVoiceError(sttErrorMessage(e instanceof SttError ? e.code : 'failed', bn))
      return null
    } finally { setListening(false) }
  }, [bn])
  const stop = () => abortRef.current?.abort()
  return { engine, listening, partial, voiceError, listen, stop }
}

// ------------------------------------------------------------------ Speak
type Turn = { role: 'me' | 'ai'; text: string; correction?: Correction; words?: { word: string; meaning_bn: string }[] }

function SpeakTab({ lang, userId, online, onSignIn }: Props) {
  const bn = lang === 'bn'
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [userTurns, setUserTurns] = useState(0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [rate, setRate] = useState(0.9)
  const [award, setAward] = useState<SpeakingAward | null>(null)
  const voice = useVoiceInput(bn)
  const endRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [turns, busy])

  if (!userId) return <SignInGate bn={bn} onSignIn={onSignIn}>{bn ? 'AI-এর সঙ্গে ইংরেজিতে কথা বলতে সাইন ইন করো (বিনামূল্যে)।' : 'Sign in (free) to talk with the AI partner.'}</SignInGate>

  const start = (s: Scenario) => {
    setScenario(s); setTurns([{ role: 'ai', text: s.opener }]); setConversationId(null); setUserTurns(0); setAward(null); setError('')
    if (autoSpeak) void speak(s.opener, { rate })
  }

  const send = async (text: string) => {
    const message = text.trim().slice(0, 600)
    if (!message || !scenario || busy) return
    if (!online) { setError(errorMessage({ message: 'offline' }, bn)); return }
    setBusy(true); setError(''); setDraft('')
    setTurns(t => [...t, { role: 'me', text: message }])
    try {
      // The opener is local; the server conversation starts with the first learner turn.
      const r = await speakTurn(scenario.id, message, conversationId)
      setConversationId(r.conversation_id)
      setUserTurns(r.user_turns)
      setTurns(t => [...t, { role: 'ai', text: r.reply, correction: r.correction.needed ? r.correction : undefined, words: r.new_words }])
      if (autoSpeak) void speak(r.reply, { rate })
    } catch (e) {
      setError(errorMessage(e, bn))
      setTurns(t => t.slice(0, -1)); setDraft(message)   // let the learner retry the same sentence
    } finally { setBusy(false) }
  }

  const finish = async () => {
    if (!conversationId) return
    setBusy(true)
    try { setAward(await completeSpeaking(conversationId)) } catch (e) { setError(errorMessage(e, bn)) } finally { setBusy(false) }
  }

  if (!scenario) return (
    <div className="dib-grid" data-testid="dib-scenarios">
      <p className="ai-hint dib-span">{bn
        ? 'একটি পরিস্থিতি বেছে নাও। মাইকে বলো (বা টাইপ করো) — AI উত্তর দেবে, ভুল হলে বাংলায় বুঝিয়ে দেবে। ৪টি উত্তরের পর সেশন শেষ করলে ১০ XP + টোকেন।'
        : 'Pick a situation. Speak (or type); the AI replies and explains mistakes in Bangla. Finish after 4 replies for 10 XP + tokens.'}</p>
      {SCENARIOS.map(s => (
        <button key={s.id} className="dib-card" onClick={() => start(s)} data-testid={`scenario-${s.id}`}>
          <b>{bn ? s.title_bn : s.title_en}</b>
          <small>{s.ssc_link_bn}</small>
        </button>
      ))}
    </div>
  )

  return (
    <div className="dib-chat">
      <div className="dib-chat-head">
        <button className="text-link" onClick={() => { stopSpeaking(); setScenario(null) }}>← {bn ? 'পরিস্থিতি' : 'Scenarios'}</button>
        <b>{bn ? scenario.title_bn : scenario.title_en}</b>
        <label className="dib-toggle"><input type="checkbox" checked={autoSpeak} onChange={e => setAutoSpeak(e.target.checked)} /> <Volume2 size={14} /></label>
        <select aria-label={bn ? 'কথার গতি' : 'Speech rate'} value={rate} onChange={e => setRate(Number(e.target.value))}>
          <option value={0.7}>{bn ? 'ধীরে' : 'Slow'}</option><option value={0.9}>{bn ? 'স্বাভাবিক' : 'Normal'}</option><option value={1.05}>{bn ? 'দ্রুত' : 'Fast'}</option>
        </select>
      </div>
      <div className="dib-messages" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={`dib-msg ${t.role}`}>
            <p>{t.text}</p>
            {t.role === 'ai' && ttsSupported() && <button className="dib-icon" aria-label="Listen again" onClick={() => void speak(t.text, { rate })}><Volume2 size={14} /></button>}
            {t.correction && (
              <div className="dib-correction">
                <span><s>{t.correction.you_said}</s> → <b>{t.correction.better}</b></span>
                {t.correction.tip_bn && <small>{t.correction.tip_bn}</small>}
              </div>
            )}
            {t.words && t.words.length > 0 && <div className="dib-words">{t.words.map(w => <span key={w.word}>{w.word} · {w.meaning_bn}</span>)}</div>}
          </div>
        ))}
        {busy && <div className="dib-msg ai"><Loader2 className="spin" size={16} /></div>}
        {voice.listening && <div className="dib-msg me partial">{voice.partial || (bn ? 'শুনছি…' : 'Listening…')}</div>}
        <div ref={endRef} />
      </div>
      {(error || voice.voiceError) && <p className="dib-error" role="alert">{error || voice.voiceError}</p>}
      {award && (
        <p className="dib-award" role="status">
          {award.reason === 'awarded' ? (bn ? `দারুণ! +${bnDigits(award.xp_awarded)} XP, +${bnDigits(award.tokens_awarded)} টোকেন` : `Great! +${award.xp_awarded} XP, +${award.tokens_awarded} tokens`)
            : award.reason === 'daily_cap' ? (bn ? 'আজ ৩টি সেশনের পুরস্কার পেয়ে গেছ — অনুশীলন চালিয়ে যাও!' : 'Daily reward limit (3 sessions) reached — keep practising!')
              : award.reason === 'already_awarded' ? (bn ? 'এই সেশনের পুরস্কার আগেই পেয়েছ।' : 'Already rewarded.')
                : (bn ? 'আরও কয়েকটি উত্তর দাও (অন্তত ৪টি)।' : 'Reply a few more times (at least 4).')}
        </p>
      )}
      <form className="dib-input" onSubmit={e => { e.preventDefault(); void send(draft) }}>
        {voice.engine && voice.engine !== 'none' && (
          <button type="button" className={`dib-mic ${voice.listening ? 'on' : ''}`} disabled={busy} data-testid="dib-mic"
            aria-label={voice.listening ? 'Stop' : 'Speak'}
            onClick={async () => { if (voice.listening) { voice.stop(); return } const heard = await voice.listen(); if (heard) await send(heard) }}>
            {voice.listening ? <Square size={18} /> : <Mic size={18} />}
          </button>
        )}
        <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={600} data-testid="dib-speak-input"
          placeholder={voice.engine === 'none' ? (bn ? 'ইংরেজিতে টাইপ করো…' : 'Type in English…') : (bn ? 'মাইকে বলো বা টাইপ করো…' : 'Speak or type…')} />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Send"><Send size={16} /></button>
      </form>
      <div className="dib-finish">
        <small>{bn ? `তোমার উত্তর: ${bnDigits(userTurns)}/৪` : `Your replies: ${userTurns}/4`}</small>
        <button disabled={busy || userTurns < 4 || !conversationId || award?.reason === 'awarded'} onClick={() => void finish()} data-testid="dib-finish">
          <CheckCircle2 size={15} /> {bn ? 'সেশন শেষ করো ও XP নাও' : 'Finish & earn XP'}
        </button>
      </div>
    </div>
  )
}

// -------------------------------------------------------------------- Ask
function AskTab({ lang, userId, online, onSignIn }: Props) {
  const bn = lang === 'bn'
  const [q, setQ] = useState('')
  const [items, setItems] = useState<{ q: string; a: string }[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!userId) return <SignInGate bn={bn} onSignIn={onSignIn}>{bn ? 'ইংরেজির যেকোনো প্রশ্ন করতে সাইন ইন করো (বিনামূল্যে)।' : 'Sign in (free) to ask English questions.'}</SignInGate>
  const ask = async (text: string) => {
    const question = text.trim().slice(0, 1500)
    if (!question || busy) return
    if (!online) { setError(errorMessage({ message: 'offline' }, bn)); return }
    setBusy(true); setError('')
    try {
      const r = await askEnglish(question, conversationId)
      setConversationId(r.conversation_id)
      setItems(list => [{ q: question, a: r.answer }, ...list].slice(0, 20)); setQ('')
    } catch (e) { setError(errorMessage(e, bn)) } finally { setBusy(false) }
  }
  return (
    <div className="dib-ask">
      <form onSubmit={e => { e.preventDefault(); void ask(q) }}>
        <textarea value={q} onChange={e => setQ(e.target.value)} maxLength={1500} rows={3} data-testid="dib-ask-input"
          placeholder={bn ? 'যেমন: "Since আর for-এর পার্থক্য কী?" বা তোমার লেখা paragraph পেস্ট করে ভুল দেখতে বলো।' : 'e.g. "Difference between since and for?"'} />
        <button type="submit" disabled={busy || !q.trim()}>{busy ? <Loader2 className="spin" size={16} /> : <Send size={16} />} {bn ? 'জিজ্ঞাসা করো' : 'Ask'}</button>
      </form>
      <div className="dib-chips">{ASK_SUGGESTIONS.map(s => <button key={s} onClick={() => void ask(s)} disabled={busy}>{s}</button>)}</div>
      {error && <p className="dib-error" role="alert">{error}</p>}
      {items.map((it, i) => (
        <article key={i} className="dib-answer"><b>{it.q}</b><Markdown source={it.a} /></article>
      ))}
    </div>
  )
}

// ----------------------------------------------------------------- Listen
type DrillMode = 'listen' | 'dictation' | 'read'

function ListenTab({ lang }: Props) {
  const bn = lang === 'bn'
  const [level, setLevel] = useState<Drill['level']>('A1')
  const [mode, setMode] = useState<DrillMode>('dictation')
  const [idx, setIdx] = useState(0)
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<ScoreResult | null>(null)
  const [showText, setShowText] = useState(false)
  const voice = useVoiceInput(bn)
  const list = DRILLS.filter(d => d.level === level)
  const drill = list[idx % list.length]
  const tts = ttsSupported()

  const reset = (next = idx) => { setIdx(next); setTyped(''); setResult(null); setShowText(false); stopSpeaking() }

  return (
    <div className="dib-listen">
      <p className="ai-hint">{bn
        ? 'শোনা (Listening) বাংলাদেশের শিক্ষার্থীদের সবচেয়ে দুর্বল দক্ষতা। এখানে ফোনের নিজস্ব ভয়েস ব্যবহার হয় — ইন্টারনেট লাগে না।'
        : "Listening is Bangladeshi learners' weakest skill. This uses your phone's own voice — no internet needed."}</p>
      <div className="dib-row">
        {(['A1', 'A2', 'B1'] as const).map(l => <button key={l} className={`filter-chip ${level === l ? 'selected' : ''}`} onClick={() => { setLevel(l); reset(0) }}>{l}</button>)}
        <span className="dib-sep" />
        {([['dictation', 'শুনে লেখো', 'Dictation'], ['read', 'জোরে পড়ো', 'Read aloud'], ['listen', 'শুধু শোনো', 'Listen']] as const).map(([m, b, e]) =>
          <button key={m} className={`filter-chip ${mode === m ? 'selected' : ''}`} onClick={() => { setMode(m); reset() }}>{bn ? b : e}</button>)}
      </div>
      {!tts && mode !== 'read' && <p className="dib-error">{bn ? 'এই ডিভাইসে টেক্সট-টু-স্পিচ নেই। "জোরে পড়ো" মোড ব্যবহার করো।' : 'Text-to-speech is unavailable here. Use Read aloud.'}</p>}
      <div className="dib-drill" data-testid="dib-drill">
        <small>{bn ? `বাক্য ${bnDigits(idx % list.length + 1)}/${bnDigits(list.length)}` : `Sentence ${idx % list.length + 1}/${list.length}`}</small>
        {(mode === 'read' || mode === 'listen' || showText || result) && <p className="dib-target">{drill.text}</p>}
        {(mode === 'listen' || result) && <p className="dib-bn">{drill.bn}</p>}
        <div className="dib-row">
          {tts && <button onClick={() => void speak(drill.text, { rate: 0.85 })}><Volume2 size={15} /> {bn ? 'শোনো' : 'Play'}</button>}
          {tts && <button onClick={() => void speak(drill.text, { rate: 0.6 })}>{bn ? 'ধীরে' : 'Slow'}</button>}
          {mode === 'dictation' && !result && <button onClick={() => setShowText(s => !s)}>{bn ? 'লেখা দেখাও' : 'Show text'}</button>}
        </div>
        {mode === 'dictation' && (
          <form className="dib-input" onSubmit={e => { e.preventDefault(); setResult(alignWords(drill.text, typed)) }}>
            <Keyboard size={16} />
            <input value={typed} onChange={e => setTyped(e.target.value)} placeholder={bn ? 'যা শুনলে তা লেখো…' : 'Type what you hear…'} data-testid="dib-dictation-input" />
            <button type="submit" disabled={!typed.trim()}>{bn ? 'যাচাই' : 'Check'}</button>
          </form>
        )}
        {mode === 'read' && (
          voice.engine === 'none'
            ? <p className="dib-error">{sttErrorMessage('unsupported', bn)}</p>
            : <button className={`dib-mic big ${voice.listening ? 'on' : ''}`} onClick={async () => {
              if (voice.listening) { voice.stop(); return }
              const heard = await voice.listen(); if (heard) setResult(alignWords(drill.text, heard))
            }}>{voice.listening ? <Square size={18} /> : <Mic size={18} />} {voice.listening ? (voice.partial || (bn ? 'শুনছি…' : 'Listening…')) : (bn ? 'বাক্যটি জোরে পড়ো' : 'Read it aloud')}</button>
        )}
        {voice.voiceError && mode === 'read' && <p className="dib-error">{voice.voiceError}</p>}
        {result && <ScoreView result={result} bn={bn} />}
        <div className="dib-row">
          <button onClick={() => reset(idx + 1)} data-testid="dib-next">{bn ? 'পরের বাক্য →' : 'Next →'}</button>
          {result && <button onClick={() => reset()}>{bn ? 'আবার' : 'Retry'}</button>}
        </div>
      </div>
    </div>
  )
}

function ScoreView({ result, bn }: { result: ScoreResult; bn: boolean }) {
  const band = scoreBand(result.score)
  return (
    <div className={`dib-score ${band.tone}`} data-testid="dib-score">
      <strong>{bn ? bnDigits(result.score) : result.score}% · {bn ? band.bn : band.en}</strong>
      <p>{result.words.map((w, i) => <span key={i} className={w.status} title={w.heard ? `heard: ${w.heard}` : undefined}>{w.word} </span>)}</p>
      {result.extra.length > 0 && <small>{bn ? 'অতিরিক্ত: ' : 'Extra: '}{result.extra.join(' ')}</small>}
    </div>
  )
}

// -------------------------------------------------------------------- SSC
const BLUEPRINT_FALLBACK: BlueprintItem[] = [
  ['1-1', 'সিন প্যাসেজ — MCQ', 'Seen comprehension: MCQ', 7], ['1-2', 'সিন প্যাসেজ — প্রশ্নের উত্তর', 'Answering questions', 10],
  ['1-3', 'সিন প্যাসেজ — শূন্যস্থান পূরণ', 'Gap filling', 5], ['1-4', 'আনসিন — ইনফরমেশন ট্রান্সফার', 'Information transfer', 5],
  ['1-5', 'আনসিন — সামারি লিখন', 'Writing summary', 10], ['1-6', 'ম্যাচিং', 'Matching', 5], ['1-7', 'বাক্য পুনর্বিন্যাস', 'Rearranging', 8],
  ['1-8', 'কবিতা থেকে প্রশ্ন', 'Poems', 10], ['1-9', 'গল্প থেকে প্রশ্ন', 'Stories', 10], ['1-10', 'গল্প সম্পূর্ণকরণ', 'Completing a story', 15],
  ['1-11', 'ডায়ালগ লিখন', 'Writing dialogue', 15],
  ['2-1', 'ক্লু-সহ শূন্যস্থান পূরণ', 'Gap filling with clues', 10], ['2-2', 'সাবস্টিটিউশন টেবিল', 'Substitution table', 5],
  ['2-3', 'রাইট ফর্ম অফ ভার্বস', 'Right form of verbs', 10], ['2-4', 'বাক্য পরিবর্তন', 'Changing sentences', 10], ['2-5', 'ট্যাগ প্রশ্ন', 'Tag questions', 5],
  ['2-6', 'সাফিক্স ও প্রিফিক্স', 'Suffix & prefix', 5], ['2-7', 'প্রিপজিশন', 'Prepositions', 5], ['2-8', 'কানেক্টর', 'Connectors', 5],
  ['2-9', 'বিরামচিহ্ন', 'Punctuation', 5], ['2-10', 'প্যারাগ্রাফ লিখন', 'Paragraph', 10], ['2-11', 'ই-মেইল / চিঠি / আবেদনপত্র', 'E-mail / letter / application', 10],
  ['2-12', 'ছোট রচনা', 'Short composition', 20],
].map(([id, title_bn, title_en, marks]) => ({ id: id as string, title_bn: title_bn as string, title_en: title_en as string, marks: marks as number, paper: (String(id).startsWith('1') ? 1 : 2) as 1 | 2 }))

const GRAMMAR_COURSE = 'dibashala-ssc-english-2nd'
const CACHE_KEY = 'dibashala-ssc2027-cache'

function SscTab({ lang, online, onOpenCourse, onPractiseDialogue }: Props & { onPractiseDialogue: () => void }) {
  const bn = lang === 'bn'
  const [schedule, setSchedule] = useState<ExamPaper[]>(SSC_2027_SCHEDULE)
  const [blueprint, setBlueprint] = useState<BlueprintItem[]>(BLUEPRINT_FALLBACK)
  const now = new Date()

  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
      if (cached?.schedule?.length) setSchedule(cached.schedule)
      if (cached?.blueprint?.length) setBlueprint(cached.blueprint)
    } catch { /* corrupt cache: keep built-in data */ }
    if (!supabase || !online) return
    let cancelled = false
    void (async () => {
      const [s, b] = await Promise.all([
        supabase!.from('exam_schedule').select('paper_code, title_bn, title_en, subject_code, exam_date').eq('exam', 'ssc_2027').order('exam_date'),
        supabase!.from('curriculum_chapters').select('subject_code, chapter_no, title_bn, title_en, exam_marks')
          .in('subject_code', ['ssc_english_1', 'ssc_english_2']).eq('syllabus_year', 2027).order('chapter_no'),
      ])
      if (cancelled) return
      const sched = (s.data ?? []) as ExamPaper[]
      const bp: BlueprintItem[] = (b.data ?? []).filter(r => r.exam_marks).map(r => ({
        id: `${r.subject_code === 'ssc_english_1' ? 1 : 2}-${r.chapter_no}`, title_bn: r.title_bn, title_en: r.title_en ?? r.title_bn,
        marks: r.exam_marks as number, paper: r.subject_code === 'ssc_english_1' ? 1 : 2,
      }))
      if (sched.length) setSchedule(sched)
      if (bp.length) setBlueprint(bp)
      if (sched.length || bp.length) localStorage.setItem(CACHE_KEY, JSON.stringify({ schedule: sched.length ? sched : undefined, blueprint: bp.length ? bp : undefined }))
    })()
    return () => { cancelled = true }
  }, [online])

  const first = [...schedule].sort((a, b) => a.exam_date.localeCompare(b.exam_date))[0]
  const daysToStart = first ? daysUntil(first.exam_date, now) : 0
  const next = nextPaper(schedule, now)
  const phase = phaseFor(daysToStart, !next)
  const eng1 = schedule.find(p => p.paper_code === '107')
  const focus = todaysFocus(blueprint, now, 2)
  const n = (x: number) => (bn ? bnDigits(x) : String(x))
  const phaseText: Record<string, [string, string]> = {
    foundation: ['ভিত্তি গড়ার সময়: প্রতিদিন গ্রামার + ১টি লেখা (paragraph/letter)।', 'Foundation: daily grammar + one piece of writing.'],
    practice: ['অনুশীলনের সময়: প্রতি সপ্তাহে একটি পূর্ণ প্রশ্নপত্র সময় ধরে লেখো।', 'Practice: one timed full paper every week.'],
    revision: ['শেষ রিভিশন: মডেল টেস্ট + রিভিশন কার্ড, নতুন কিছু কম।', 'Final revision: model tests + review cards.'],
    exam: ['পরীক্ষা চলছে — ঘুম, পানি আর আত্মবিশ্বাস! শুভকামনা।', 'Exams are on — sleep, water and confidence. Good luck!'],
    done: ['SSC ২০২৭ শেষ। অভিনন্দন! এখন কথা বলার অনুশীলন চালিয়ে যাও।', 'SSC 2027 is over. Keep practising speaking!'],
  }

  return (
    <div className="dib-ssc" data-testid="dib-ssc">
      <div className="dib-count">
        <div><strong>{n(Math.max(daysToStart, 0))}</strong><span>{bn ? 'দিন বাকি — SSC ২০২৭ শুরু' : 'days to SSC 2027'}</span></div>
        {eng1 && <div><strong>{n(Math.max(daysUntil(eng1.exam_date, now), 0))}</strong><span>{bn ? 'দিন — ইংরেজি ১ম পত্র' : 'days to English 1st'}</span></div>}
        {next && <div><strong className="small">{bn ? next.title_bn : next.title_en}</strong><span>{bn ? 'পরের পরীক্ষা' : 'Next paper'} · {next.exam_date}</span></div>}
      </div>
      <p className="dib-phase">{phaseText[phase][bn ? 0 : 1]}</p>

      <h3>{bn ? 'আজকের ইংরেজি ফোকাস' : "Today's English focus"}</h3>
      <div className="dib-grid">
        {focus.map(f => (
          <div key={f.id} className="dib-card static">
            <b>{bn ? f.title_bn : f.title_en}</b>
            <small>{bn ? `${f.paper === 1 ? '১ম' : '২য়'} পত্র · ${bnDigits(f.marks)} নম্বর` : `Paper ${f.paper} · ${f.marks} marks`}</small>
          </div>
        ))}
      </div>
      <div className="dib-row">
        <button className="course-cta" onClick={() => onOpenCourse(GRAMMAR_COURSE)} data-testid="dib-open-grammar"><BookOpen size={15} /> {bn ? 'গ্রামার কোর্স ও কুইজ (অফলাইনে চলে)' : 'Grammar course & quizzes (works offline)'}</button>
        <button className="course-cta" onClick={onPractiseDialogue}><Sparkles size={15} /> {bn ? 'Dialogue লেখার জন্য কথা বলে অনুশীলন' : 'Practise dialogues by speaking'}</button>
      </div>

      <h3>{bn ? 'নম্বর বণ্টন (পূর্ণ সিলেবাস)' : 'Marks blueprint (full syllabus)'}</h3>
      {[1, 2].map(p => (
        <div key={p} className="dib-blueprint">
          <b>{bn ? `ইংরেজি ${p === 1 ? '১ম' : '২য়'} পত্র` : `English paper ${p}`}</b>
          {blueprint.filter(i => i.paper === p).map(i => (
            <div key={i.id} className="dib-bar"><span>{bn ? i.title_bn : i.title_en}</span><i style={{ width: `${i.marks * 4}%` }} /><em>{n(i.marks)}</em></div>
          ))}
        </div>
      ))}

      <h3>{bn ? 'পরীক্ষার রুটিন' : 'Exam timetable'}</h3>
      <table className="dib-table">
        <tbody>{schedule.map(p => (
          <tr key={p.paper_code} className={next?.paper_code === p.paper_code ? 'next' : ''}>
            <td>{p.exam_date}</td><td>{bn ? p.title_bn : p.title_en}</td><td>{p.paper_code}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="ai-hint">{bn ? 'সূত্র: আন্তঃশিক্ষা বোর্ড সমন্বয় কমিটির প্রকাশিত রুটিন। পরিবর্তন হলে বোর্ডের নোটিশ দেখো।' : 'Source: Inter-Education Boards timetable. Always confirm with official board notices.'}</p>
    </div>
  )
}
