/**
 * NCTB curriculum map: subjects → chapters, flagging SSC 2026 short-syllabus
 * chapters and which chapters already have DIBASALA lessons. Cached in
 * IndexedDB so it also works offline after the first visit.
 */
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { idbGet, idbSet } from '../lib/offlineDb'

type Subject = { code: string; name_bn: string; name_en: string; stage: string; stream: string | null; sort_order: number }
type Chapter = { id: string; subject_code: string; chapter_no: number; title_bn: string; title_en: string | null; in_short_syllabus: boolean; syllabus_year: number }
type Linked = { chapter_id: string; course_slug: string }
type MapData = { subjects: Subject[]; chapters: Chapter[]; linked: Linked[]; fetched_at: string }

const bnDigits = (n: number) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)])

export function CurriculumMap({ lang, online, onOpenCourse }: { lang: 'bn' | 'en'; online: boolean; onOpenCourse: (slug: string) => void }) {
  const bn = lang === 'bn'
  const [data, setData] = useState<MapData | null>(null)
  const [subject, setSubject] = useState<string>('')
  const [shortOnly, setShortOnly] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const cached = await idbGet<MapData>('meta', 'curriculum-map')
      if (cached && !cancelled) { setData(cached); setSubject(s => s || cached.subjects[0]?.code || '') }
      if (!online || !supabase) return
      const [s, c, l] = await Promise.all([
        supabase.from('curriculum_subjects').select('code, name_bn, name_en, stage, stream, sort_order').order('sort_order'),
        supabase.from('curriculum_chapters').select('id, subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year').order('chapter_no'),
        supabase.from('lessons').select('chapter_id, courses!inner(slug)').eq('status', 'published').not('chapter_id', 'is', null),
      ])
      if (cancelled) return
      if (s.error || c.error || l.error) { if (!cached) setError((s.error || c.error || l.error)!.message); return }
      const fresh: MapData = {
        subjects: s.data as Subject[], chapters: c.data as Chapter[],
        linked: (l.data ?? []).map(r => ({ chapter_id: r.chapter_id as string, course_slug: (r.courses as unknown as { slug: string }).slug })),
        fetched_at: new Date().toISOString(),
      }
      setData(fresh); setSubject(x => x || fresh.subjects[0]?.code || '')
      await idbSet('meta', 'curriculum-map', fresh)
    })()
    return () => { cancelled = true }
  }, [online])

  const chapters = useMemo(() => (data?.chapters ?? [])
    .filter(c => c.subject_code === subject && (!shortOnly || c.in_short_syllabus)), [data, subject, shortOnly])
  const linkFor = (id: string) => data?.linked.find(l => l.chapter_id === id)

  if (error) return <p className="auth-error">{error}</p>
  if (!data) return <p className="ai-hint">{online ? (bn ? 'লোড হচ্ছে…' : 'Loading…') : (bn ? 'সিলেবাস দেখতে একবার অনলাইনে আসো।' : 'Go online once to load the syllabus.')}</p>

  const covered = data.chapters.filter(c => c.subject_code === subject && linkFor(c.id)).length
  const total = data.chapters.filter(c => c.subject_code === subject).length

  return (
    <section className="section-block curriculum-map">
      <div className="section-heading"><div>
        <h2>{bn ? 'NCTB সিলেবাস ম্যাপ' : 'NCTB syllabus map'}</h2>
        <p>{bn ? 'SSC ২০২৬ — প্রতিটি অধ্যায়, সংক্ষিপ্ত সিলেবাস চিহ্নসহ' : 'SSC 2026 — every chapter, with short-syllabus flags'}</p>
      </div></div>
      <div className="filter-row">
        {data.subjects.map(s => (
          <button key={s.code} className={`filter-chip ${subject === s.code ? 'selected' : ''}`} onClick={() => setSubject(s.code)}>
            {bn ? s.name_bn : s.name_en}
          </button>))}
        <label className="filter-chip" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={shortOnly} onChange={e => setShortOnly(e.target.checked)} />
          {bn ? 'শুধু সংক্ষিপ্ত সিলেবাস' : 'Short syllabus only'}
        </label>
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
                <span>{c.in_short_syllabus ? (bn ? '★ সংক্ষিপ্ত সিলেবাসে আছে' : '★ In short syllabus') : (bn ? 'পূর্ণ সিলেবাস' : 'Full syllabus')}
                  {link ? (bn ? ' · পাঠ প্রস্তুত' : ' · lesson ready') : (bn ? ' · পাঠ তৈরি হচ্ছে' : ' · lesson in production')}</span>
              </div>
              {link && <button className="text-link" onClick={() => onOpenCourse(link.course_slug)}><BookOpen size={14} />{bn ? 'পড়ো' : 'Read'}</button>}
            </div>)
        })}
      </div>
    </section>
  )
}
