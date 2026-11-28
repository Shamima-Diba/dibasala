import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetForTests, idbAll } from '../offlineDb'
import { backoffDelay, enqueue, flushOutbox, listOutbox, uuid } from '../outbox'

describe('outbox', () => {
  beforeEach(async () => {
    __resetForTests()
    indexedDB.deleteDatabase('dibasala-offline')
  })

  it('generates RFC 4122 v4 ids', () => {
    for (let i = 0; i < 50; i++) expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('keeps the caller-provided client attempt id (idempotency key)', async () => {
    const id = uuid()
    const item = await enqueue('quiz_attempt', { quiz_id: 'q', answers: { a: 'A' } }, null, id)
    expect(item.id).toBe(id)
    expect((await listOutbox()).map(i => i.id)).toEqual([id])
  })

  it('de-duplicates pending lesson completions', async () => {
    const a = await enqueue('lesson_complete', { lesson_id: 'L1', seconds_spent: 10 }, 'u1')
    const b = await enqueue('lesson_complete', { lesson_id: 'L1', seconds_spent: 99 }, 'u1')
    expect(b.id).toBe(a.id)
    expect(await idbAll('outbox')).toHaveLength(1)
  })

  it('orders items by creation time', async () => {
    const first = await enqueue('quiz_attempt', { quiz_id: 'q1', answers: {} }, 'u')
    await new Promise(r => setTimeout(r, 5))
    const second = await enqueue('quiz_attempt', { quiz_id: 'q2', answers: {} }, 'u')
    expect((await listOutbox()).map(i => i.id)).toEqual([first.id, second.id])
  })

  it('exponential backoff is capped at 6 hours', () => {
    expect(backoffDelay(1)).toBe(30_000)
    expect(backoffDelay(2)).toBe(60_000)
    expect(backoffDelay(5)).toBe(480_000)
    expect(backoffDelay(50)).toBe(6 * 60 * 60 * 1000)
  })

  it('does nothing for guests (never uploads without an account)', async () => {
    await enqueue('quiz_attempt', { quiz_id: 'q', answers: {} }, null)
    const report = await flushOutbox(null)
    expect(report).toEqual({ synced: [], failed: 0, dead: 0, skipped: 0 })
    expect(await listOutbox()).toHaveLength(1)
  })
})
