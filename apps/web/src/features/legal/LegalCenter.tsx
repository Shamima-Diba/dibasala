/**
 * In-app legal & about pages (bundled, so they open offline). Same content as
 * the public /privacy, /terms, /delete-account and /about pages.
 */
import { ArrowLeft, ChevronRight, ExternalLink, FileText } from 'lucide-react'
import { LEGAL_DOCS, SITE_URL, type LegalId } from './content'

export function LegalCenter({ lang, doc, onOpen }: { lang: 'bn' | 'en'; doc: LegalId | null; onOpen: (id: LegalId | null) => void }) {
  const bn = lang === 'bn'
  const current = doc ? LEGAL_DOCS.find(d => d.id === doc) ?? null : null

  if (!current) return (
    <section className="section-block" data-testid="legal-index">
      <div className="section-heading"><div>
        <h2>{bn ? 'নীতি ও তথ্য' : 'Policies & info'}</h2>
        <p>{bn ? 'সহজ ভাষায় — বাংলা ও ইংরেজিতে' : 'In plain language — Bangla and English'}</p>
      </div></div>
      <div className="list-card">
        {LEGAL_DOCS.map(d => (
          <button key={d.id} className="list-row" data-testid={`legal-${d.id}`} onClick={() => onOpen(d.id)}>
            <span className="list-icon"><FileText size={18} /></span>
            <span className="list-text"><b>{d.title[lang]}</b><small>{d.summary[lang]}</small></span>
            <ChevronRight size={18} aria-hidden />
          </button>
        ))}
      </div>
    </section>
  )

  return (
    <article className="section-block legal-doc" data-testid={`legal-doc-${current.id}`}>
      <button className="back-link" onClick={() => onOpen(null)}><ArrowLeft size={16} />{bn ? 'সব নীতি' : 'All policies'}</button>
      <h2 className="legal-title">{current.title[lang]}</h2>
      <p className="legal-summary">{current.summary[lang]}</p>
      {current.sections.map((sec, i) => (
        <section key={i} className="legal-section">
          <h3>{sec.h[lang]}</h3>
          {groupLines(sec.p[lang]).map((g, j) => Array.isArray(g)
            ? <ul key={j}>{g.map((l, k) => <li key={k}>{l}</li>)}</ul>
            : <p key={j}>{g}</p>)}
        </section>
      ))}
      <a className="text-link" href={`${SITE_URL}/${current.slug}`} target="_blank" rel="noopener noreferrer">
        {bn ? 'ওয়েবে খোলো' : 'Open on the web'} <ExternalLink size={14} />
      </a>
    </article>
  )
}

/** Consecutive "• " lines become one list; other lines stay paragraphs, in order. */
export function groupLines(lines: string[]): (string | string[])[] {
  const out: (string | string[])[] = []
  for (const l of lines) {
    if (l.startsWith('• ')) {
      const last = out[out.length - 1]
      if (Array.isArray(last)) last.push(l.slice(2)); else out.push([l.slice(2)])
    } else out.push(l)
  }
  return out
}
