import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetForTests, idbAll, idbDelete, idbGet, idbSet, persistent } from '../offlineDb'

describe('offlineDb (IndexedDB)', () => {
  beforeEach(() => __resetForTests())

  it('round-trips values per store and isolates stores', async () => {
    await idbSet('bundles', 'a', { v: 1 })
    await idbSet('meta', 'a', 'meta-value')
    expect(await idbGet('bundles', 'a')).toEqual({ v: 1 })
    expect(await idbGet('meta', 'a')).toBe('meta-value')
    expect(persistent).toBe(true)
  })

  it('overwrites, lists and deletes', async () => {
    await idbSet('outbox', 'x', 1)
    await idbSet('outbox', 'x', 2)
    await idbSet('outbox', 'y', 3)
    expect((await idbAll<number>('outbox')).sort()).toEqual([2, 3])
    await idbDelete('outbox', 'x')
    expect(await idbGet('outbox', 'x')).toBeUndefined()
    await idbDelete('outbox', 'does-not-exist') // no throw
  })
})
