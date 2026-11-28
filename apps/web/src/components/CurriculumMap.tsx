/**
 * NCTB curriculum map: subjects → chapters per exam year. SSC 2026 used a
 * short syllabus; SSC 2027 is the FULL syllabus (every chapter examinable),
 * and English items carry their exam marks. Also flags chapters and which chapters already have DIBASALA lessons. Cached in
 * IndexedDB so it also works offline after the first visit.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, CheckCircle2, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { idbGet, idbSet } from '../lib/offlineDb'

type Subject = { code: string; name_bn: string; name_en: string; stage: string; stream: string | null; sort_order: number }
type Chapter = { id: string; subject_code: string; chapter_no: number; title_bn: string; title_en: string | null; in_short_syllabus: boolean; syllabus_year: number; exam_marks?: number | null; review_note?: string | null }
// Free global resources for the same topic (Wikipedia, PhET…), link-checked daily by the autopilot.
type GlobalLink = { subject_code: string; chapter_no: number; provider: string; title: string; url: string; lang: string }
type Mastery = { chapter_id: string; level: 0 | 1 | 2 | 3 | 4 }
type Linked = { chapter_id: string; course_slug: string }
type MapData = { subjects: Subject[]; chapters: Chapter[]; linked: Linked[]; global?: GlobalLink[]; fetched_at: string }

const MASTERY: [string, string][] = [['', ''], ['শুরু করেছ', 'Started'], ['পাঠ শেষ', 'Lessons done'], ['কুইজ পাস', 'Quiz passed'], ['আয়ত্ত', 'Mastered']]

const bnDigits = (n: number) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)])

export function CurriculumMap({ lang, online, userId = null, onOpenCourse }: { lang: 'bn' | 'en'; online: boolean; userId?: string | null; onOpenCourse: (slug: string) => void }) {
  const bn = lang === 'bn'
  const [data, setData] = useState<MapData | null>(null)
  const [subject, setSubject] = useState<string>('')
  const [shortOnly, setShortOnly] = useState(false)
  const [year, setYear] = useState(2027)
  const [error, setError] = useState('')
  const [mastery, setMastery] = useState<Map<string, number>>(new Map())

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const cached = await idbGet<MapData>('meta', 'curriculum-map')
      if (cached && !cancelled) { setData(cached); setSubject(s => s || cached.subjects[0]?.code || '') }
      if (!online || !supabase) return
      const [s, c, l, g] = await Promise.all([
        supabase.from('curriculum_subjects').select('code, name_bn, name_en, stage, stream, sort_order').order('sort_order'),
        supabase.from('curriculum_chapters').select('id, subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year, exam_marks, review_note').order('chapter_no'),
        supabase.from('lessons').select('chapter_id, courses!inner(slug)').eq('status', 'published').not('chapter_id', 'is', null),
        supabase.from('chapter_global_links').select('subject_code, chapter_no, provider, title, url, lang').eq('active', true).order('provider'),
      ])
      if (cancelled) return
      if (s.error || c.error || l.error) { if (!cached) setError((s.error || c.error || l.error)!.message); return }
      const fresh: MapData = {
        subjects: s.data as Subject[], chapters: c.data as Chapter[],
        linked: (l.data ?? []).map(r => ({ chapter_id: r.chapter_id as string, course_slug: (r.courses as unknown as { slug: string }).slug })),
        // Global links are optional: a failure there must not hide the syllabus.
        global: g.error ? (cached?.global ?? []) : (g.data as GlobalLink[]),
        fetched_at: new Date().toISOString(),
      }
      setData(fresh); setSubject(x => x || fresh.subjects[0]?.code || '')
      await idbSet('meta', 'curriculum-map', fresh)
    })()
    return () => { cancelled = true }
  }, [online])

  // Years present in the data (older caches may only have 2026).
  const years = useMemo(() => [...new Set((data?.chapters ?? []).map(c => c.syllabus_year))].sort((a, b) => b - a), [data])
  const activeYear = years.includes(year) ? year : (years[0] ?? year)
  const isShortYear = activeYear === 2026
  // Personal mastery badges (signed-in only; never cached across accounts).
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
  // A lesson linked to a chapter in ANY syllabus year covers the same
  // (subject, chapter_no) in other years: chapter content does not change.
  const linkByKey = useMemo(() => {
    const keyOf = new Map((data?.chapters ?? []).map(c => [c.id, `${c.subject_code}#${c.chapter_no}`]))
    const m = new Map<string, Linked>()
    for (const l of data?.linked ?? []) { const k = keyOf.get(l.chapter_id); if (k && !m.has(k)) m.set(k, l) }
    return m
  }, [data])
  const linkFor = (id: string) => {
    const c = data?.chapters.find(x => x.id === id)
    return data?.linked.find(l => l.chapter_id === id) ?? (c ? linkByKey.get(`${c.subject_code}#${c.chapter_no}`) : undefined)
  }

  const globalFor = (c: Chapter) => (data?.global ?? []).filter(g => g.subject_code === c.subject_code && g.chapter_no === c.chapter_no).slice(0, 4)

  if (error) return <p className="auth-error">{error}</p>
  if (!data) return <p className="ai-hint">{online ? (bn ? 'লোড হচ্ছে…' : 'Loading…') : (bn ? 'সিলেবাস দেখতে একবার অনলাইনে আসো।' : 'Go online once to load the syllabus.')}</p>

  const inYear = data.chapters.filter(c => c.subject_code === subject && c.syllabus_year === activeYear)
  const covered = inYear.filter(c => linkFor(c.id)).length
  const total = inYear.length

  return (
    <section className="section-block curriculum-map">
      <div className="section-heading"><div>
        <h2>{bn ? 'NCTB সিলেবাস ম্যাপ' : 'NCTB syllabus map'}</h2>
        <p>{isShortYear
          ? (bn ? 'SSC ২০২৬ — প্রতিটি অধ্যায়, সংক্ষিপ্ত সিলেবাস চিহ্নসহ' : 'SSC 2026 — every chapter, with short-syllabus flags')
          : (bn ? `SSC ${bnDigits(activeYear)} — পূর্ণ সিলেবাস: সব অধ্যায় পরীক্ষায় আসবে` : `SSC ${activeYear} — full syllabus: every chapter is examinable`)}</p>
      </div></div>
      {years.length > 1 && (
        <div className="filter-row">
          {years.map(y => (
            <button key={y} className={`filter-chip ${activeYear === y ? 'selected' : ''}`} onClick={() => setYear(y)} data-testid={`syllabus-year-${y}`}>
              SSC {bn ? bnDigits(y) : y}
            </button>))}
        </div>
      )}
      <div className="filter-row">
        {data.subjects.map(s => (
          <button key={s.code} className={`filter-chip ${subject === s.code ? 'selected' : ''}`} onClick={() => setSubject(s.code)}>
            {bn ? s.name_bn : s.name_en}
          </button>))}
        {isShortYear && <label className="filter-chip" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={shortOnly} onChange={e => setShortOnly(e.target.checked)} />
          {bn ? 'শুধু সংক্ষিপ্ত সিলেবাস' : 'Short syllabus only'}
        </label>}
      </div>
      <p className="ai-hint">{bn ? `DIBASALA পাঠ আছে: ${bnDigits(covered)}/${bnDigits(total)} অধ্যায়` : `DIBASALA lessons available: ${covered}/${total} chapters`}</p>
      <div className="mini-course-list">
        {chapters.map(c => {
          const link = linkFor(c.id)
          return (
            <div key={c.id} className="mini-course">
              <div className={`mini-icon ${link ? 'green' : 'purple'}`}>{link ? <CheckCircle2 size={17} /> : (bn ? bnDigits(c.chapter_no) : c.chapter_no)}</div>
              <div className="mini-info">
                <b>{bn ? `অধ্যায় ${bnDigits(c.chapter_no)}: ${c.title_bn}` : `Ch ${c.chapter_no}: ${c.title_en ?? c.title_bn}`}</b>
                <span>{c.exam_marks ? (bn ? `${bnDigits(c.exam_marks)} নম্বর` : `${c.exam_marks} marks`)
                  : !isShortYear ? (bn ? 'পরীক্ষায় আসবে' : 'Examinable')
                  : c.in_short_syllabus ? (bn ? '★ সংক্ষিপ্ত সিলেবাসে আছে' : '★ In short syllabus') : (bn ? 'পূর্ণ সিলেবাস' : 'Full syllabus')}
                  {link ? (bn ? ' · পাঠ প্রস্তুত' : ' · lesson ready') : (bn ? ' · পাঠ তৈরি হচ্ছে' : ' · lesson in production')}
                  {(mastery.get(c.id) ?? 0) > 0 && <em className={`cm-mastery l${mastery.get(c.id)}`}>{MASTERY[mastery.get(c.id)!][bn ? 0 : 1]}</em>}</span>
                {c.review_note && <small className="cm-note"><AlertTriangle size={11} /> {c.review_note}</small>}
                {globalFor(c).length > 0 && <div className="cm-links">
                  {globalFor(c).map(gl => (
                    <a key={gl.url} href={gl.url} target="_blank" rel="noopener noreferrer" title={gl.title}>
                      {gl.provider === 'phet' ? 'PhET' : gl.provider === 'wikipedia' ? `Wikipedia${gl.lang === 'bn' ? ' (বাংলা)' : ''}` : gl.provider}<ExternalLink size={10} />
                    </a>))}
                </div>}
              </div>
              {link && <button className="text-link" onClick={() => onOpenCourse(link.course_slug)}><BookOpen size={14} />{bn ? 'পড়ো' : 'Read'}</button>}
            </div>)
        })}
      </div>
    </section>
  )
}
