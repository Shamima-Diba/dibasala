/**
 * Free research search. Runs from the learner's browser (each phone has its
 * own IP, so no shared server quota is consumed):
 *   1. DOAJ — only peer-reviewed open-access journals, keyless, CORS *.
 *   2. Crossref fallback — kept only when a Creative Commons licence is
 *      present, so every result shown is genuinely free to read.
 * OpenAlex is deliberately not used: its keyless tier is budgeted per IP and
 * Bangladeshi mobile carriers put thousands of users behind one CGNAT IP.
 */

export type Article = {
  title: string
  authors: string[]
  year: number | null
  venue: string | null
  url: string
  doi: string | null
  abstract: string | null
  source: 'DOAJ' | 'Crossref'
}

/** DOAJ's path segment is Elasticsearch query syntax: keep letters, numbers, spaces only. */
export function sanitizeQuery(raw: string): string {
  return raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
}

const safeUrl = (u: unknown): string | null => {
  if (typeof u !== 'string') return null
  try {
    const p = new URL(u.trim())
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.toString() : null
  } catch { return null }
}
const cleanDoi = (d: unknown): string | null => {
  if (typeof d !== 'string') return null
  const m = /10\.\d{4,9}\/\S+/.exec(d.trim())
  return m ? m[0] : null
}
const stripTags = (s: unknown): string | null => {
  if (typeof s !== 'string') return null
  const t = s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, 1200) : null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseDoaj(body: any): Article[] {
  const out: Article[] = []
  for (const r of Array.isArray(body?.results) ? body.results : []) {
    const b = r?.bibjson ?? {}
    const title = stripTags(b.title)
    if (!title) continue
    const doi = cleanDoi((b.identifier ?? []).find((i: { type?: string }) => String(i?.type).toLowerCase() === 'doi')?.id)
    const links: { type?: string; url?: string }[] = Array.isArray(b.link) ? b.link : []
    const url = safeUrl(links.find(l => l.type === 'fulltext')?.url) ?? safeUrl(links[0]?.url) ?? (doi ? `https://doi.org/${doi}` : null)
    if (!url) continue
    const year = Number.parseInt(String(b.year ?? ''), 10)
    out.push({
      title,
      authors: (Array.isArray(b.author) ? b.author : []).map((a: { name?: string }) => String(a?.name ?? '').trim()).filter(Boolean).slice(0, 6),
      year: Number.isFinite(year) && year > 1800 && year < 2100 ? year : null,
      venue: stripTags(b.journal?.title),
      url, doi, abstract: stripTags(b.abstract), source: 'DOAJ',
    })
  }
  return out
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseCrossref(body: any): Article[] {
  const out: Article[] = []
  for (const it of Array.isArray(body?.message?.items) ? body.message.items : []) {
    const licences: { URL?: string }[] = Array.isArray(it?.license) ? it.license : []
    if (!licences.some(l => /creativecommons\.org/i.test(String(l?.URL ?? '')))) continue   // free-to-read only
    const title = stripTags(Array.isArray(it.title) ? it.title[0] : it.title)
    const doi = cleanDoi(it.DOI)
    const url = safeUrl(it.URL) ?? (doi ? `https://doi.org/${doi}` : null)
    if (!title || !url) continue
    const year = it?.published?.['date-parts']?.[0]?.[0]
    out.push({
      title,
      authors: (Array.isArray(it.author) ? it.author : []).map((a: { given?: string; family?: string }) => `${a?.given ?? ''} ${a?.family ?? ''}`.trim()).filter(Boolean).slice(0, 6),
      year: Number.isInteger(year) ? year : null,
      venue: stripTags(Array.isArray(it['container-title']) ? it['container-title'][0] : null),
      url, doi, abstract: stripTags(it.abstract), source: 'Crossref',
    })
  }
  return out
}

export const doajUrl = (q: string, n = 10) =>
  `https://doaj.org/api/search/articles/${encodeURIComponent(q)}?pageSize=${n}`
// Repeating the same Crossref filter ORs it: any of these Creative Commons
// licences (both URL schemes appear in publisher metadata).
const CC = ['by/4.0', 'by-nc/4.0', 'by-nc-nd/4.0', 'by-sa/4.0', 'by/3.0']
  .flatMap(l => [`license.url:http://creativecommons.org/licenses/${l}/`, `license.url:https://creativecommons.org/licenses/${l}/`])
  .join(',')
export const crossrefUrl = (q: string, n = 20) =>
  `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${n}&filter=${encodeURIComponent(CC)}&select=DOI,title,URL,published,license,author,container-title,abstract`

/** APA-7-style reference, the format most Bangladeshi universities expect. */
export function apaCitation(a: Article): string {
  const authors = a.authors.length === 0 ? '' : a.authors.length <= 2 ? a.authors.join(' & ') : `${a.authors[0]} et al.`
  const year = a.year ? `(${a.year})` : '(n.d.)'
  const venue = a.venue ? ` ${a.venue}.` : ''
  const link = a.doi ? ` https://doi.org/${a.doi}` : ` ${a.url}`
  return `${authors ? authors + ' ' : ''}${year}. ${a.title.replace(/\.$/, '')}.${venue}${link}`.trim()
}

export async function searchFree(raw: string, fetcher: typeof fetch = fetch, timeoutMs = 12000): Promise<{ source: 'DOAJ' | 'Crossref' | 'none'; items: Article[] }> {
  const q = sanitizeQuery(raw)
  if (q.length < 3) return { source: 'none', items: [] }
  const get = async (url: string) => {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const r = await fetcher(url, { signal: ctl.signal, headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.json()
    } finally { clearTimeout(t) }
  }
  try {
    const items = parseDoaj(await get(doajUrl(q)))
    if (items.length) return { source: 'DOAJ', items }
  } catch { /* fall through to Crossref */ }
  const items = parseCrossref(await get(crossrefUrl(q))).slice(0, 10)
  return { source: items.length ? 'Crossref' : 'none', items }
}
