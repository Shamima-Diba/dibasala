import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '../markdown'

const html = (src: string) => renderToStaticMarkup(<Markdown source={src} />)

describe('safe markdown', () => {
  it('renders headings, lists, emphasis and code', () => {
    const out = html('# শিরোনাম\n\n- এক\n- দুই\n\n1. প্রথম\n\n**গাঢ়** ও *বাঁকা* `F=ma`')
    expect(out).toContain('<h2>শিরোনাম</h2>')
    expect(out).toContain('<ul><li>এক</li><li>দুই</li></ul>')
    expect(out).toContain('<ol><li>প্রথম</li></ol>')
    expect(out).toContain('<strong>গাঢ়</strong>')
    expect(out).toContain('<em>বাঁকা</em>')
    expect(out).toContain('<code>F=ma</code>')
  })

  it('escapes raw HTML and script injection', () => {
    const out = html('<script>alert(1)</script> <img src=x onerror=alert(1)>')
    expect(out).not.toContain('<script>')
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;script&gt;')
  })

  it('only links http(s) URLs', () => {
    expect(html('[ok](https://nctb.gov.bd)')).toContain('href="https://nctb.gov.bd"')
    const bad = html('[x](javascript:alert(1))')
    expect(bad).not.toContain('href')
    expect(bad).not.toContain('javascript:alert(1)</a>')
  })

  it('renders tables and fenced code', () => {
    const out = html('| রাশি | একক |\n|---|---|\n| বল | N |\n\n```\nv = u + at\n```')
    expect(out).toContain('<th>রাশি</th>')
    expect(out).toContain('<td>N</td>')
    expect(out).toContain('<pre><code>v = u + at</code></pre>')
  })

  it('handles empty input', () => { expect(html('')).toBe('<div class="md"></div>') })
})
