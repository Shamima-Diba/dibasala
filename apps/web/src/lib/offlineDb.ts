/**
 * Minimal, dependency-free IndexedDB key/value layer for DIBASALA offline mode.
 *
 * Stores:
 *  - bundles : downloaded course bundles, keyed by course slug
 *  - outbox  : learner actions recorded offline, waiting to sync (keyed by id)
 *  - meta    : small bookkeeping values (last sync time, etc.)
 *
 * Design notes
 *  - Every call opens a short transaction; there is no long-lived state other
 *    than the cached connection promise, so tabs never deadlock each other.
 *  - If IndexedDB is unavailable (old WebView, private mode on some browsers,
 *    quota/security errors), we transparently fall back to an in-memory map so
 *    the app keeps working for the current session instead of crashing. The
 *    `persistent` flag lets the UI tell the learner downloads won't survive.
 *  - `onversionchange` closes the connection so a newer tab can upgrade.
 */

export type StoreName = 'bundles' | 'outbox' | 'meta'

const DB_NAME = 'dibasala-offline'
const DB_VERSION = 1
const STORES: StoreName[] = ['bundles', 'outbox', 'meta']

let dbPromise: Promise<IDBDatabase | null> | null = null
const memory: Record<StoreName, Map<string, unknown>> = {
  bundles: new Map(), outbox: new Map(), meta: new Map(),
}

/** True when data is written to IndexedDB (survives reloads). */
export let persistent = true

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise(resolve => {
    if (typeof indexedDB === 'undefined') { persistent = false; resolve(null); return }
    let req: IDBOpenDBRequest
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      persistent = false; resolve(null); return
    }
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name)
    }
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => { db.close(); dbPromise = null }
      resolve(db)
    }
    req.onerror = () => { persistent = false; resolve(null) }
    req.onblocked = () => { /* another tab holds an old version; wait for it */ }
  })
  return dbPromise
}

async function withStore<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  if (!db) throw new Error('no-idb')
  const tx = db.transaction(store, mode)
  const result = await promisify(fn(tx.objectStore(store)))
  if (mode === 'readwrite') {
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted (quota?)'))
    })
  }
  return result
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  try { return await withStore(store, 'readonly', s => s.get(key)) as T | undefined }
  catch (e) { if (isNoIdb(e)) return memory[store].get(key) as T | undefined; throw e }
}

export async function idbSet<T>(store: StoreName, key: string, value: T): Promise<void> {
  try { await withStore(store, 'readwrite', s => s.put(value, key)) }
  catch (e) { if (isNoIdb(e)) { memory[store].set(key, value); return } throw toQuotaError(e) }
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  try { await withStore(store, 'readwrite', s => s.delete(key)) }
  catch (e) { if (isNoIdb(e)) { memory[store].delete(key); return } throw e }
}

export async function idbAll<T>(store: StoreName): Promise<T[]> {
  try { return await withStore(store, 'readonly', s => s.getAll()) as T[] }
  catch (e) { if (isNoIdb(e)) return [...memory[store].values()] as T[]; throw e }
}

function isNoIdb(e: unknown) { return e instanceof Error && e.message === 'no-idb' }

/** Normalise browser-specific quota errors into one recognisable message. */
function toQuotaError(e: unknown): Error {
  const name = (e as { name?: string })?.name
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new Error('QUOTA_EXCEEDED')
  }
  return e instanceof Error ? e : new Error(String(e))
}

/** Ask the browser not to evict our data under storage pressure (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false } catch { return false }
}

/** Approximate storage usage for the Offline Center UI. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const est = await navigator.storage?.estimate?.()
    return est ? { usage: est.usage ?? 0, quota: est.quota ?? 0 } : null
  } catch { return null }
}

/** Test hook: reset module state between unit tests. */
export function __resetForTests() {
  dbPromise = null; persistent = true
  for (const m of Object.values(memory)) m.clear()
}
