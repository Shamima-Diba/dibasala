/**
 * Safe, tiny Markdown renderer for lesson bodies and AI answers.
 *
 * Builds React elements directly (never `dangerouslySetInnerHTML`), so any
 * HTML/script in lesson content or model output is rendered as inert text.
 * Supported: #/##/### headings, paragraphs, -/* and 1. lists, > quotes,
 * fenced ``` code, **bold**, *italic*, `code`, [text](https://…) links
 * (http/https only), and simple | tables |. Anything else falls back to text.
 */
import type { ReactNode } from 'react'

const SAFE_URL = /^https?:\/\//i

export function renderInline(text: string, keyPrefix = 'i'): ReactNode[] {
  const out: ReactNode[] = []
  // Order matters: code first so its content isn't parsed for emphasis.
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g
  let last = 0
  let m: RegExpExecArray | null
  let n = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    const key = `${keyPrefix}-${n++}`
    if (m[1]) out.push(<code key={key}>{tok.slice(1, -1)}</code>)
    else if (m[2]) out.push(<strong key={key}>{tok.slice(2, -2)}</strong>)
    else if (m[3]) out.push(<em key={key}>{tok.slice(1, -1)}</em>)
    else {
      const label = tok.slice(1, tok.indexOf(']'))
      const href = tok.slice(tok.indexOf('(') + 1, -1)
      out.push(SAFE_URL.test(href)
        ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
        : label)
    }
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  return <div className={className ?? 'md'}>{parseBlocks(source ?? '')}</div>
}

export function parseBlocks(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let k = 0
  const key = () => `b${k++}`
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }

    if (line.startsWith('```')) {
      const buf: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++])
      i++ // closing fence (or EOF)
      blocks.push(<pre key={key()}><code>{buf.join('\n')}</code></pre>)
      continue
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) {
      const level = h[1].length
      const kids = renderInline(h[2], key())
      blocks.push(level === 1 ? <h2 key={key()}>{kids}</h2> : level === 2 ? <h3 key={key()}>{kids}</h3> : <h4 key={key()}>{kids}</h4>)
      i++; continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(<li key={key()}>{renderInline(lines[i].replace(/^\s*[-*]\s+/, ''), key())}</li>); i++
      }
      blocks.push(<ul key={key()}>{items}</ul>); continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(<li key={key()}>{renderInline(lines[i].replace(/^\s*\d+[.)]\s+/, ''), key())}</li>); i++
      }
      blocks.push(<ol key={key()}>{items}</ol>); continue
    }
    if (line.startsWith('>')) {
      const buf: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''))
      blocks.push(<blockquote key={key()}>{renderInline(buf.join(' '), key())}</blockquote>); continue
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
      const head = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      blocks.push(
        <div className="md-table" key={key()}><table>
          <thead><tr>{head.map((c, j) => <th key={j}>{renderInline(c, key())}</th>)}</tr></thead>
          <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j}>{renderInline(c, key())}</td>)}</tr>)}</tbody>
        </table></div>)
      continue
    }
    const buf: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|\s*[-*]\s+|\s*\d+[.)]\s+)/.test(lines[i])) buf.push(lines[i++])
    if (!buf.length) { buf.push(lines[i++]) }
    blocks.push(<p key={key()}>{renderInline(buf.join(' '), key())}</p>)
  }
  return blocks
}
