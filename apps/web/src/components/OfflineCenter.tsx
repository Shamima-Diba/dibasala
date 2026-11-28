/**
 * Offline Center: download courses for offline study, see storage use,
 * update stale downloads and inspect/sync the offline outbox.
 */
import { useCallback, useEffect, useState } from 'react'
import { ArrowDownToLine, CheckCircle2, RefreshCw, Trash2, UploadCloud, WifiOff, AlertTriangle } from 'lucide-react'
import { checkForUpdates, downloadBundle, listBundles, removeBundle, type StoredBundle } from '../lib/bundles'
import { discard, listOutbox, subscribe, type OutboxItem } from '../lib/outbox'
import { persistent, requestPersistentStorage, storageEstimate } from '../lib/offlineDb'
import { bnDigits, friendlyError, num } from '../lib/i18n'

export type OfflineCourse = { slug: string; title: string; lessons: number }

const fmtBytesRaw = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`
const fmtBytes = (n: number, bn = true) => (bn ? bnDigits(fmtBytesRaw(n)) : fmtBytesRaw(n))

export function OfflineCenter({ lang, online, courses, userId, onSyncNow, onBundlesChanged }: {
  lang: 'bn' | 'en'
  online: boolean
  courses: OfflineCourse[]
  userId: string | null
  onSyncNow: () => Promise<void>
  onBundlesChanged: () => void
}) {
  const bn = lang === 'bn'
  const [bundles, setBundles] = useState<StoredBundle[]>([])
  const [outbox, setOutbox] = useState<OutboxItem[]>([])
  const [stale, setStale] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)

  const reload = useCallback(async () => {
    const [b, o, u] = await Promise.all([listBundles(), listOutbox(), storageEstimate()])
    setBundles(b); setOutbox(o); setUsage(u)
  }, [])

  useEffect(() => { void reload(); return subscribe(() => { void reload() }) }, [reload])
  useEffect(() => {
    if (!online || !bundles.length) return
    checkForUpdates().then(r => setStale(r.stale)).catch(() => { /* stays as-is offline */ })
  }, [online, bundles.length])

  const download = async (slug: string) => {
    setBusy(slug); setError('')
    try {
      await requestPersistentStorage()
      await downloadBundle(slug)
      setStale(s => s.filter(x => x !== slug))
      await reload(); onBundlesChanged()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg === 'QUOTA_EXCEEDED'
        ? (bn ? 'ডিভাইসে জায়গা নেই। কিছু কোর্স মুছে আবার চেষ্টা করো।' : 'Device storage is full. Remove a course and try again.')
        : friendlyError(e, lang))
    } finally { setBusy(null) }
  }
  const remove = async (slug: string) => {
    setBusy(slug)
    try { await removeBundle(slug); await reload(); onBundlesChanged() } finally { setBusy(null) }
  }
  const sync = async () => { setBusy('sync'); try { await onSyncNow(); await reload() } finally { setBusy(null) } }

  const pending = outbox.filter(i => i.status === 'pending')
  const dead = outbox.filter(i => i.status === 'dead')
  const totalBytes = bundles.reduce((a, b) => a + b.bytes, 0)

  return (
    <section className="section-block offline-center">
      <div className="section-heading">
        <div>
          <h2>{bn ? 'অফলাইন শেখা' : 'Offline learning'}</h2>
          <p>{bn ? 'একবার ডাউনলোড করো, তারপর ইন্টারনেট ছাড়াই পড়ো ও কুইজ দাও। নেট ফিরলে ফলাফল নিজে থেকেই সিঙ্ক হবে।'
                 : 'Download once, then read and take quizzes without internet. Results sync automatically when you are back online.'}</p>
        </div>
      </div>

      <div className="oc-status glass">
        <span className={`oc-dot ${online ? 'on' : 'off'}`} />
        <b>{online ? (bn ? 'অনলাইন' : 'Online') : (bn ? 'অফলাইন' : 'Offline')}</b>
        <span>{bn ? `${num(lang, bundles.length)}টি কোর্স ডাউনলোড · ${fmtBytes(totalBytes, bn)}` : `${bundles.length} downloaded · ${fmtBytes(totalBytes, bn)}`}</span>
        {usage && usage.quota > 0 && <span className="oc-muted">{bn ? 'ডিভাইস স্টোরেজ' : 'Device storage'}: {fmtBytes(usage.usage, bn)} / {fmtBytes(usage.quota, bn)}</span>}
        {!persistent && <span className="oc-warn"><AlertTriangle size={14} />{bn ? 'এই ব্রাউজারে অফলাইন সেভ স্থায়ী নয়' : 'This browser cannot keep offline data'}</span>}
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}

      <div className="oc-list">
        {courses.map(c => {
          const b = bundles.find(x => x.course.slug === c.slug)
          const isStale = stale.includes(c.slug)
          return (
            <div key={c.slug} className="oc-row glass" data-testid={`offline-course-${c.slug}`}>
              <div className="mini-info">
                <b>{c.title}</b>
                <span>{b
                  ? (bn ? `ডাউনলোড হয়েছে · ${num(lang, b.lessons.length)}টি পাঠ · ${num(lang, b.quizzes.length)}টি কুইজ · ${fmtBytes(b.bytes, bn)}` : `Downloaded · ${b.lessons.length} lessons · ${b.quizzes.length} quizzes · ${fmtBytes(b.bytes, bn)}`)
                  : (bn ? `${num(lang, c.lessons)}টি পাঠ · ডাউনলোড হয়নি` : `${c.lessons} lessons · not downloaded`)}</span>
              </div>
              {b && !isStale && <CheckCircle2 size={18} className="oc-ok" aria-label="downloaded" data-testid="bundle-ready" />}
              {(!b || isStale) && (
                <button className="oc-btn" data-testid="bundle-download" disabled={!online || busy !== null} onClick={() => { void download(c.slug) }}>
                  {busy === c.slug ? '…' : isStale ? <><RefreshCw size={14} />{bn ? 'আপডেট' : 'Update'}</> : <><ArrowDownToLine size={14} />{bn ? 'ডাউনলোড' : 'Download'}</>}
                </button>
              )}
              {b && (
                <button className="oc-btn ghost" disabled={busy !== null} onClick={() => { void remove(c.slug) }} aria-label={bn ? 'মুছে ফেলো' : 'Remove'}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )
        })}
        {!courses.length && <div className="empty-state"><WifiOff size={22} /><strong>{bn ? 'কোর্স তালিকা পেতে একবার অনলাইনে এসো।' : 'Go online once to load the course list.'}</strong></div>}
      </div>

      <div className="section-heading" style={{ marginTop: 22 }}>
        <div>
          <h2>{bn ? 'সিঙ্কের অপেক্ষায়' : 'Waiting to sync'}</h2>
          <p>{userId
            ? (bn ? 'অফলাইনে দেওয়া কুইজ সার্ভারে যাচাই হয়ে XP ও রিভিশন কার্ড তৈরি হবে।' : 'Offline quizzes are graded on the server, then XP and review cards are created.')
            : (bn ? 'সাইন ইন করলে এই ডিভাইসের অফলাইন কাজ তোমার অ্যাকাউন্টে সিঙ্ক হবে।' : 'Sign in to sync the offline work on this device to your account.')}</p>
        </div>
        <button className="oc-btn" disabled={!online || !userId || !pending.length || busy !== null} onClick={() => { void sync() }}>
          <UploadCloud size={14} />{busy === 'sync' ? '…' : (bn ? 'এখনই সিঙ্ক' : 'Sync now')}
        </button>
      </div>
      <div className="oc-list" data-testid="outbox">
        {pending.map(i => (
          <div key={i.id} className="oc-row glass">
            <div className="mini-info">
              <b>{i.kind === 'quiz_attempt' ? (bn ? 'কুইজের উত্তর' : 'Quiz answers') : (bn ? 'পাঠ সম্পন্ন' : 'Lesson completed')}</b>
              <span>{new Date(i.created_at).toLocaleString(bn ? 'bn-BD' : 'en-GB')}{i.attempts ? ` · ${bn ? 'চেষ্টা' : 'tries'} ${num(lang, i.attempts)}` : ''}</span>
            </div>
          </div>
        ))}
        {dead.map(i => (
          <div key={i.id} className="oc-row glass oc-dead">
            <div className="mini-info">
              <b>{bn ? 'সিঙ্ক করা যায়নি' : 'Could not sync'}</b>
              <span>{bn ? 'সার্ভার এই কাজটি গ্রহণ করেনি (হয়তো কুইজটি বদলেছে)। বাদ দিয়ে আবার করো।' : 'The server did not accept this item (the quiz may have changed). Dismiss and redo it.'}</span>
            </div>
            <button className="oc-btn ghost" onClick={() => { void discard(i.id) }}>{bn ? 'বাদ দাও' : 'Dismiss'}</button>
          </div>
        ))}
        {!outbox.length && <p className="ai-hint">{bn ? 'সব কাজ সিঙ্ক হয়ে গেছে ✓' : 'Everything is synced ✓'}</p>}
      </div>
    </section>
  )
}
