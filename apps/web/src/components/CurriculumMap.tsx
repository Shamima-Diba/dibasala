/**
 * NCTB curriculum map: subjects → chapters per exam year. SSC 2026 used a
 * short syllabus; SSC 2027 is the FULL syllabus (every chapter examinable).
 *
 * Every chapter is ACTIONABLE, not a list of static links:
 *   • পড়ো           — open the DIBASALA lesson (when one exists)
 *   • সৃজনশীল        — practise a real-format creative question for it
 *   • বাংলায় বুঝিয়ে দাও — opens the AI tutor pre-filled for this chapter
 *   • global links   — Wikipedia opens the light mobile page; PhET is marked
 *                      as data-heavy; "দেখেছি ✓" is remembered on the device
 * Cached in IndexedDB so the map also works offline after the first visit.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, Bot, Check, CheckCircle2, ChevronDown, ExternalLink, PenLine } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { idbGet, idbSet } from '../lib/offlineDb'
import { friendlyError, num } from '../lib/i18n'
import { Skeleton } from './Skeleton'

type Subject = { code: string; name_bn: string; name_en: string; stage: string; stream: string | null; sort_order: number }
type Chapter = { id: string; subject_code: string; chapter_no: number; title_bn: string; title_en: string | null; in_short_syllabus: boolean; syllabus_year: number; exam_marks?: number | null; review_note?: string | null }
type GlobalLink = { subject_code: string; chapter_no: number; provider: string; title: string; url: string; lang: string }
type Mastery = { chapter_id: string; level: 0 | 1 | 2 | 3 | 4 }
type Linked = { chapter_id: string; course_slug: string }
type CqKey = { subject_code: string; chapter_no: number }
type MapData = { subjects: Subject[]; chapters: Chapter[]; linked: Linked[]; global?: GlobalLink[]; cq?: CqKey[]; fetched_at: string }

const MASTERY: [string, string][] = [['', ''], ['শুরু করেছ', 'Started'], ['পাঠ শেষ', 'Lessons done'], ['কুইজ পাস', 'Quiz passed'], ['আয়ত্ত', 'Mastered']]
const SEEN_KEY = 'dibasala-links-seen'

/** Wikipedia → its mobile site (≈3–5× less data on phones); other URLs unchanged. */
export function lightUrl(url: string): string {
  try {
    const u = new URL(url)
    const m = /^([a-z-]+)\.wikipedia\.org$/.exec(u.hostname)
    if (m && m[1] !== 'm') u.hostname = `${m[1]}.m.wikipedia.org`
    return u.toString()
  } catch { return url }
}
/** Rough data cost label so learners on mobile data can choose. */
export function dataCost(provider: string, bn: boolean): { label: string; heavy: boolean } {
  if (provider === 'phet') return { label: bn ? 'সিমুলেশন · ভারী (Wi-Fi ভালো)' : 'Simulation · heavy (Wi-Fi best)', heavy: true }
  return { label: bn ? 'লেখা · হালকা' : 'Text · light', heavy: false }
}
function readSeen(): string[] { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(v) ? v.slice(-500) : [] } catch { return [] } }

export function CurriculumMap({ lang, online, userId = null, onOpenCourse, onAskAi, onPracticeCq }: {
  lang: 'bn' | 'en'; online: boolean; userId?: string | null
  onOpenCourse: (slug: string) => void
  onAskAi?: (prompt: string) => void
  onPracticeCq?: (subject: string, chapter: number) => void
}) {
  const bn = lang === 'bn'
  const [data, setData] = useState<MapData | null>(null)
  const [subject, setSubject] = useState<string>('')
  const [shortOnly, setShortOnly] = useState(false)
  const [year, setYear] = useState(2027)
  const [error, setError] = useState('')
  const [mastery, setMastery] = useState<Map<string, number>>(new Map())
  const [open, setOpen] = useState<string | null>(null)
  const [seen, setSeen] = useState<string[]>(readSeen)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const cached = await idbGet<MapData>('meta', 'curriculum-map').catch(() => undefined)
      if (cached && !cancelled) { setData(cached); setSubject(s => s || cached.subjects[0]?.code || '') }
      if (!online || !supabase) { if (!cached && !cancelled) setError(bn ? 'সিলেবাস দেখতে একবার অনলাইনে এসো — তারপর অফলাইনেও দেখা যাবে।' : 'Go online once to load the syllabus; it then works offline.'); return }
      const [s, c, l, g, q] = await Promise.all([
        supabase.from('curriculum_subjects').select('code, name_bn, name_en, stage, stream, sort_order').order('sort_order'),
        supabase.from('curriculum_chapters').select('id, subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year, exam_marks, review_note').order('chapter_no'),
        supabase.from('lessons').select('chapter_id, courses!inner(slug)').eq('status', 'published').not('chapter_id', 'is', null),
        supabase.from('chapter_global_links').select('subject_code, chapter_no, provider, title, url, lang').eq('active', true).order('provider'),
        supabase.from('creative_questions').select('subject_code, chapter_no').eq('status', 'published'),
      ])
      if (cancelled) return
      const fail = s.error || c.error || l.error
      if (fail) { if (!cached) setError(friendlyError(fail, lang)); return }
      const fresh: MapData = {
        subjects: s.data as Subject[], chapters: c.data as Chapter[],
        linked: (l.data ?? []).map(r => ({ chapter_id: r.chapter_id as string, course_slug: (r.courses as unknown as { slug: string }).slug })),
        // Optional extras: a failure there must not hide the syllabus.
        global: g.error ? (cached?.global ?? []) : (g.data as GlobalLink[]),
        cq: q.error ? (cached?.cq ?? []) : (q.data as CqKey[]),
        fetched_at: new Date().toISOString(),
      }
      setData(fresh); setError(''); setSubject(x => x || fresh.subjects[0]?.code || '')
      await idbSet('meta', 'curriculum-map', fresh).catch(() => {})
    })()
    return () => { cancelled = true }
  }, [online, lang, bn])

  const years = useMemo(() => [...new Set((data?.chapters ?? []).map(c => c.syllabus_year))].sort((a, b) => b - a), [data])
  const activeYear = years.includes(year) ? year : (years[0] ?? year)
  const isShortYear = activeYear === 2026
  useEffect(() => {
    setMastery(new Map())
    if (!supabase || !userId || !online) return
    let off = false
    void supabase.rpc('my_chapter_mastery', { p_year: activeYear }).then(({ data: m, error: e }) => {
      if (off || e || !Array.isArray(m)) return
      setMastery(new Map((m as Mastery[]).map(x => [x.chapter_id, x.level])))
    })
    return () => { off = true }
  }, [userId, online, activeYear])

  const chapters = useMemo(() => (data?.chapters ?? [])
    .filter(c => c.subject_code === subject && c.syllabus_year === activeYear && (!isShortYear || !shortOnly || c.in_short_syllabus)),
  [data, subject, shortOnly, activeYear, isShortYear])
  // A lesson linked to a chapter in ANY syllabus year covers the same (subject, chapter_no).
  const linkByKey = useMemo(() => {
    const keyOf = new Map((data?.chapters ?? []).map(c => [c.id, `${c.subject_code}#${c.chapter_no}`]))
    const m = new Map<string, Linked>()
    for (const l of data?.linked ?? []) { const k = keyOf.get(l.chapter_id); if (k && !m.has(k)) m.set(k, l) }
    return m
  }, [data])
  const cqCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const k of data?.cq ?? []) m.set(`${k.subject_code}#${k.chapter_no}`, (m.get(`${k.subject_code}#${k.chapter_no}`) ?? 0) + 1)
    return m
  }, [data])
  const linkFor = (c: Chapter) => data?.linked.find(l => l.chapter_id === c.id) ?? linkByKey.get(`${c.subject_code}#${c.chapter_no}`)
  const globalFor = (c: Chapter) => (data?.global ?? []).filter(g => g.subject_code === c.subject_code && g.chapter_no === c.chapter_no).slice(0, 4)

  const markSeen = (url: string) => setSeen(old => {
    if (old.includes(url)) return old
    const next = [...old, url].slice(-500)
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)) } catch { /* storage full */ }
    return next
  })

  if (error && !data) return <section className="section-block"><p className="friendly-error" role="alert">{error}</p></section>
  if (!data) return <section className="section-block"><Skeleton lines={5} label={bn ? 'সিলেবাস লোড হচ্ছে' : 'Loading syllabus'} /></section>

  const inYear = data.chapters.filter(c => c.subject_code === subject && c.syllabus_year === activeYear)
  const covered = inYear.filter(c => linkFor(c)).length
  const subjectName = (code: string) => { const s = data.subjects.find(x => x.code === code); return s ? (bn ? s.name_bn : s.name_en) : code }

  return (
    <section className="section-block curriculum-map" data-testid="curriculum-map">
      <div className="section-heading"><div>
        <h2>{bn ? 'NCTB সিলেবাস' : 'NCTB syllabus'}</h2>
        <p>{isShortYear
          ? (bn ? 'SSC ২০২৬ — প্রতিটি অধ্যায়, সংক্ষিপ্ত সিলেবাস চিহ্নসহ' : 'SSC 2026 — every chapter, with short-syllabus flags')
          : (bn ? `SSC ${num(lang, activeYear)} — পূর্ণ সিলেবাস: সব অধ্যায় পরীক্ষায় আসবে` : `SSC ${activeYear} — full syllabus: every chapter is examinable`)}</p>
      </div></div>
      {years.length > 1 && (
        <div className="chip-scroll">
          {years.map(y => (
            <button key={y} className={`filter-chip ${activeYear === y ? 'selected' : ''}`} onClick={() => setYear(y)} data-testid={`syllabus-year-${y}`}>
              SSC {num(lang, y)}
            </button>))}
        </div>)}
      <div className="chip-scroll">
        {data.subjects.map(s => (
          <button key={s.code} className={`filter-chip ${subject === s.code ? 'selected' : ''}`} onClick={() => { setSubject(s.code); setOpen(null) }}>
            {bn ? s.name_bn : s.name_en}
          </button>))}
      </div>
      {isShortYear && <label className="toggle-row"><input type="checkbox" checked={shortOnly} onChange={e => setShortOnly(e.target.checked)} />{bn ? 'শুধু সংক্ষিপ্ত সিলেবাস' : 'Short syllabus only'}</label>}
      <div className="coverage">
        <span>{bn ? `DIBASALA পাঠ: ${num(lang, covered)}/${num(lang, inYear.length)} অধ্যায়` : `DIBASALA lessons: ${covered}/${inYear.length} chapters`}</span>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${inYear.length ? Math.round((covered / inYear.length) * 100) : 0}%` }} /></div>
      </div>
      <div className="list-card">
        {chapters.map(c => {
          const link = linkFor(c)
          const lvl = mastery.get(c.id) ?? 0
          const cq = cqCount.get(`${c.subject_code}#${c.chapter_no}`) ?? 0
          const links = globalFor(c)
          const isOpen = open === c.id
          const title = bn ? c.title_bn : (c.title_en ?? c.title_bn)
          return (
            <div key={c.id} className={`chapter ${isOpen ? 'open' : ''}`} data-testid="chapter-row">
              <button className="list-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)}>
                <span className={`list-icon ${link ? 'done' : ''}`}>{link ? <CheckCircle2 size={18} /> : num(lang, c.chapter_no)}</span>
                <span className="list-text">
                  <b>{bn ? `অধ্যায় ${num(lang, c.chapter_no)}: ${title}` : `Ch ${c.chapter_no}: ${title}`}</b>
                  <small>
                    {c.exam_marks ? (bn ? `${num(lang, c.exam_marks)} নম্বর` : `${c.exam_marks} marks`)
                      : !isShortYear ? (bn ? 'পরীক্ষায় আসবে' : 'Examinable')
                      : c.in_short_syllabus ? (bn ? '★ সংক্ষিপ্ত সিলেবাসে' : '★ Short syllabus') : (bn ? 'পূর্ণ সিলেবাস' : 'Full syllabus')}
                    {link ? (bn ? ' · পাঠ আছে' : ' · lesson ready') : ''}
                    {cq ? (bn ? ` · ${num(lang, cq)}টি সৃজনশীল` : ` · ${cq} CQ`) : ''}
                  </small>
                  {lvl > 0 && <em className={`cm-mastery l${lvl}`}>{MASTERY[lvl][bn ? 0 : 1]}</em>}
                </span>
                <ChevronDown size={18} className="chev" aria-hidden />
              </button>
              {isOpen && (
                <div className="chapter-actions">
                  {c.review_note && <small className="cm-note"><AlertTriangle size={13} /> {c.review_note}</small>}
                  <div className="btn-grid">
                    {link && <button className="btn primary" onClick={() => onOpenCourse(link.course_slug)}><BookOpen size={16} />{bn ? 'পাঠ পড়ো' : 'Read lesson'}</button>}
                    {cq > 0 && onPracticeCq && <button className="btn" data-testid="chapter-cq" onClick={() => onPracticeCq(c.subject_code, c.chapter_no)}><PenLine size={16} />{bn ? 'সৃজনশীল অনুশীলন' : 'Practise CQ'}</button>}
                    {onAskAi && <button className="btn ghost" data-testid="chapter-ai" onClick={() => onAskAi(bn
                      ? `${subjectName(c.subject_code)}, অধ্যায় ${num(lang, c.chapter_no)}: "${c.title_bn}" — মূল ধারণাগুলো সহজ বাংলায় বুঝিয়ে দাও, একটি বাস্তব উদাহরণ আর SSC-তে কোন ধরনের প্রশ্ন আসে তা বলো।`
                      : `${subjectName(c.subject_code)}, chapter ${c.chapter_no}: "${c.title_en ?? c.title_bn}" — explain the key ideas simply with one real-life example and the kind of SSC questions asked.`)}>
                      <Bot size={16} />{bn ? 'বাংলায় বুঝিয়ে দাও' : 'Explain simply'}</button>}
                  </div>
                  {links.length > 0 && (
                    <div className="ext-links">
                      <small>{bn ? 'বিশ্বমানের ফ্রি রিসোর্স (রোজ লিংক যাচাই করা হয়):' : 'Free world-class resources (links checked daily):'}</small>
                      {links.map(gl => {
                        const cost = dataCost(gl.provider, bn)
                        const wasSeen = seen.includes(gl.url)
                        return (
                          <a key={gl.url} className={`ext-link ${wasSeen ? 'seen' : ''}`} href={lightUrl(gl.url)} target="_blank" rel="noopener noreferrer" onClick={() => markSeen(gl.url)}>
                            <span className="ext-name">{gl.provider === 'phet' ? 'PhET' : gl.provider === 'wikipedia' ? 'Wikipedia' : gl.provider}{gl.lang === 'bn' ? (bn ? ' (বাংলা)' : ' (Bangla)') : ''}</span>
                            <span className="ext-title" lang={gl.lang === 'bn' ? 'bn' : 'en'}>{gl.title}</span>
                            <small className={cost.heavy ? 'heavy' : ''}>{wasSeen ? (bn ? 'দেখেছ ✓' : 'Seen ✓') : cost.label}</small>
                            {wasSeen ? <Check size={14} aria-hidden /> : <ExternalLink size={14} aria-hidden />}
                          </a>)
                      })}
                    </div>)}
                  {!link && cq === 0 && links.length === 0 && <small className="ai-hint">{bn ? 'এই অধ্যায়ের পাঠ তৈরি হচ্ছে — ততক্ষণ AI-কে জিজ্ঞাসা করো।' : 'Lesson in production — ask the AI meanwhile.'}</small>}
                </div>)}
            </div>)
        })}
      </div>
    </section>
  )
}
