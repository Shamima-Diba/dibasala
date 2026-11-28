import { describe, expect, it, vi } from 'vitest'
import { apaCitation, crossrefUrl, doajUrl, parseCrossref, parseDoaj, sanitizeQuery, searchFree } from '../logic'

// Shapes copied from live DOAJ / Crossref responses (Nov 2026).
const doaj = { total: 1055, results: [{ bibjson: {
  title: 'Photosynthesis in <i>rice</i> under drought', year: '2018',
  journal: { title: 'Frontiers in Plant Science' },
  author: [{ name: 'A. Rahman' }, { name: 'B. Akter' }],
  identifier: [{ id: '1664-462X', type: 'eissn' }, { id: '10.3389/fpls.2018.01075', type: 'doi' }],
  link: [{ content_type: 'HTML', type: 'fulltext', url: 'https://www.frontiersin.org/article/10.3389/fpls.2018.01075/full' }],
  abstract: 'Rice <b>yield</b> depends on…',
} }, { bibjson: { title: '' } }, { bibjson: { title: 'No link', link: [{ url: 'javascript:alert(1)' }] } }] }

const crossref = { message: { items: [
  { DOI: '10.1234/open', title: ['Open paper'], URL: 'https://doi.org/10.1234/open', license: [{ URL: 'https://creativecommons.org/licenses/by/4.0/' }],
    published: { 'date-parts': [[2021, 5]] }, author: [{ given: 'Rina', family: 'Das' }], 'container-title': ['J. Test'] },
  { DOI: '10.1234/closed', title: ['Paywalled'], URL: 'https://doi.org/10.1234/closed', license: [{ URL: 'https://www.elsevier.com/tdm/userlicense/1.0/' }] },
] } }

describe('sanitizeQuery', () => {
  it('strips Elasticsearch syntax but keeps Bangla and digits', () => {
    expect(sanitizeQuery('rice AND (yield:*) OR "drought"~2')).toBe('rice AND yield OR drought 2')
    expect(sanitizeQuery('  ধান   চাষ ২০২৪! ')).toBe('ধান চাষ ২০২৪')
    expect(sanitizeQuery('x'.repeat(300))).toHaveLength(120)
  })
})

describe('parsers', () => {
  it('parses DOAJ, strips HTML, prefers full text, drops unsafe/empty rows', () => {
    const [a, ...rest] = parseDoaj(doaj)
    expect(rest).toHaveLength(0)
    expect(a).toMatchObject({ title: 'Photosynthesis in rice under drought', year: 2018, venue: 'Frontiers in Plant Science',
      doi: '10.3389/fpls.2018.01075', source: 'DOAJ', authors: ['A. Rahman', 'B. Akter'] })
    expect(a.url).toBe('https://www.frontiersin.org/article/10.3389/fpls.2018.01075/full')
    expect(a.abstract).toBe('Rice yield depends on…')
    expect(parseDoaj(null)).toEqual([])
  })
  it('keeps only Creative-Commons Crossref items', () => {
    const items = parseCrossref(crossref)
    expect(items.map(i => i.doi)).toEqual(['10.1234/open'])
    expect(items[0]).toMatchObject({ year: 2021, authors: ['Rina Das'], venue: 'J. Test' })
  })
  it('builds encoded URLs with CC filters', () => {
    expect(doajUrl('ধান চাষ')).toContain(encodeURIComponent('ধান চাষ'))
    expect(decodeURIComponent(crossrefUrl('rice'))).toContain('license.url:https://creativecommons.org/licenses/by/4.0/')
  })
  it('formats an APA-style reference', () => {
    const [a] = parseDoaj(doaj)
    expect(apaCitation(a)).toBe('A. Rahman & B. Akter (2018). Photosynthesis in rice under drought. Frontiers in Plant Science. https://doi.org/10.3389/fpls.2018.01075')
  })
})

describe('searchFree', () => {
  const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
  it('uses DOAJ first', async () => {
    const f = vi.fn(() => ok(doaj))
    const r = await searchFree('rice drought', f as unknown as typeof fetch)
    expect(r.source).toBe('DOAJ')
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('falls back to Crossref when DOAJ fails', async () => {
    const f = vi.fn((url: string) => url.includes('doaj') ? Promise.resolve(new Response('', { status: 403 })) : ok(crossref))
    const r = await searchFree('rice drought', f as unknown as typeof fetch)
    expect(r).toMatchObject({ source: 'Crossref', items: [{ doi: '10.1234/open' }] })
  })
  it('does not call the network for a too-short query', async () => {
    const f = vi.fn()
    expect(await searchFree('?!', f as unknown as typeof fetch)).toEqual({ source: 'none', items: [] })
    expect(f).not.toHaveBeenCalled()
  })
})
