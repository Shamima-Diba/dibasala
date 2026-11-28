import { describe, expect, it } from 'vitest'
// No fake-indexeddb import: jsdom has no indexedDB, exercising the memory fallback.
import { idbAll, idbGet, idbSet } from '../offlineDb'
import * as db from '../offlineDb'

describe('offlineDb fallback without IndexedDB', () => {
  it('keeps working in memory and reports non-persistent storage', async () => {
    expect(typeof indexedDB).toBe('undefined')
    await idbSet('bundles', 'k', { ok: true })
    expect(await idbGet('bundles', 'k')).toEqual({ ok: true })
    expect(await idbAll('bundles')).toHaveLength(1)
    expect(db.persistent).toBe(false)
  })
})
