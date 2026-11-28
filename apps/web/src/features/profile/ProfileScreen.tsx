/**
 * Profile & settings — also the in-app home of every store-compliance right:
 *   • edit name / class / SSC year (mirrored to public.profiles when signed in)
 *   • language, theme, data saver
 *   • download my data (export_my_data → JSON file)            [access/portability]
 *   • delete AI chat history (delete_my_ai_history)            [erasure, partial]
 *   • delete account (re-auth + typed DELETE → delete_my_account) [Play + Apple]
 *   • legal documents, reviewer shortcut, sign out, app version
 * Local data is wiped after account deletion so nothing personal stays on the
 * phone either.
 */
import { useEffect, useState } from 'react'
import { ChevronRight, ClipboardCheck, Download, FileText, LogOut, MessageSquareX, Moon, ShieldAlert, Sun, SunMoon, Trash2, Wifi } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { friendlyError, num } from '../../lib/i18n'
import type { Prefs, Theme } from '../../lib/prefs'
import { LEGAL_DOCS, CONTACT_EMAIL, type LegalId } from '../legal/content'

type Props = {
  lang: 'bn' | 'en'; prefs: Prefs; update: (p: Partial<Prefs>) => void
  userId: string | null; userEmail: string | null; role: string; online: boolean
  onSignIn: () => void; onSignOut: () => Promise<void> | void
  onOpenLegal: (id: LegalId) => void; onOpenReview: () => void; toast: (m: string) => void
}

export const APP_VERSION = '1.0.0'

/** Remove every DIBASALA key and the offline database from this device. */
export async function wipeLocalData(): Promise<void> {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('dibasala') || k.startsWith('sb-')) localStorage.removeItem(k)
  } catch { /* storage disabled */ }
  try { sessionStorage.clear() } catch { /* ignore */ }
  await new Promise<void>(resolve => {
    try {
      const req = indexedDB.deleteDatabase('dibasala-offline')
      req.onsuccess = req.onerror = req.onblocked = () => resolve()
    } catch { resolve() }
  })
  try { if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k) } catch { /* ignore */ }
}

export default function ProfileScreen(p: Props) {
  const { lang, prefs, update, userId, userEmail, role, online } = p
  const bn = lang === 'bn'
  const [name, setName] = useState(prefs.name)
  const [busy, setBusy] = useState<'' | 'save' | 'export' | 'ai' | 'delete'>('')
  const [err, setErr] = useState('')
  const [delOpen, setDelOpen] = useState(false)
  const reviewer = role === 'teacher' || role === 'admin'
  useEffect(() => { setName(prefs.name) }, [prefs.name])

  /** Persist profile fields locally and (when possible) to the server. */
  const saveProfile = async (patch: Partial<Prefs>) => {
    update(patch)
    if (!supabase || !userId || !online) return
    const row: Record<string, unknown> = {}
    if (patch.name !== undefined) row.display_name = patch.name.replace(/\s+/g, ' ').trim().slice(0, 60)
    if (patch.grade !== undefined) row.grade_level = patch.grade
    if (patch.lang !== undefined) row.preferred_language = patch.lang
    if (!Object.keys(row).length) return
    setBusy('save')
    const { error } = await supabase.from('profiles').update(row).eq('user_id', userId)
    setBusy('')
    if (error) p.toast(friendlyError(error, lang))
  }

  const exportData = async () => {
    if (!supabase || !userId) { p.onSignIn(); return }
    setBusy('export'); setErr('')
    const { data, error } = await supabase.rpc('export_my_data')
    setBusy('')
    if (error) { setErr(friendlyError(error, lang)); return }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `dibasala-my-data-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    p.toast(bn ? 'তোমার ডেটার ফাইল ডাউনলোড হয়েছে' : 'Your data file was downloaded')
  }

  const deleteAi = async () => {
    if (!supabase || !userId) return
    if (!window.confirm(bn ? 'সব AI কথোপকথন মুছে যাবে। নিশ্চিত?' : 'All AI conversations will be deleted. Continue?')) return
    setBusy('ai'); setErr('')
    const { data, error } = await supabase.rpc('delete_my_ai_history')
    setBusy('')
    if (error) { setErr(friendlyError(error, lang)); return }
    const n = Number((data as { deleted_conversations?: number })?.deleted_conversations ?? 0)
    p.toast(bn ? `${num(lang, n)}টি AI কথোপকথন মুছে ফেলা হয়েছে` : `Deleted ${n} AI conversation(s)`)
  }

  const themes: { id: Theme; bn: string; en: string; icon: typeof Sun }[] = [
    { id: 'system', bn: 'ফোনের মতো', en: 'System', icon: SunMoon },
    { id: 'light', bn: 'লাইট', en: 'Light', icon: Sun },
    { id: 'dark', bn: 'ডার্ক', en: 'Dark', icon: Moon },
  ]
  const initial = (prefs.name || userEmail || (bn ? 'শি' : 'S')).trim().charAt(0).toUpperCase()

  return (
    <section className="section-block profile" data-testid="profile-screen">
      <div className="profile-card">
        <div className="avatar big" aria-hidden>{initial}</div>
        <div className="profile-id">
          <b>{prefs.name || (bn ? 'শিক্ষার্থী' : 'Learner')}</b>
          <small>{bn ? `${num(lang, prefs.grade)}ম শ্রেণি · SSC ${num(lang, prefs.examYear)}` : `Class ${prefs.grade} · SSC ${prefs.examYear}`}</small>
          {userEmail ? <small className="muted" lang="en">{userEmail}</small> : <button className="btn primary sm" onClick={p.onSignIn}>{bn ? 'সাইন ইন / অ্যাকাউন্ট খোলো' : 'Sign in / create account'}</button>}
        </div>
        {reviewer && <span className="badge">{role === 'admin' ? (bn ? 'অ্যাডমিন' : 'Admin') : (bn ? 'শিক্ষক' : 'Teacher')}</span>}
      </div>

      <h3 className="group-title">{bn ? 'আমার তথ্য' : 'About me'}</h3>
      <div className="form-card">
        <label>{bn ? 'নাম' : 'Name'}
          <input value={name} maxLength={60} onChange={e => setName(e.target.value)} onBlur={() => { if (name !== prefs.name) void saveProfile({ name }) }} placeholder={bn ? 'তোমার নাম' : 'Your name'} data-testid="profile-name" />
        </label>
        <div className="form-2">
          <label>{bn ? 'শ্রেণি' : 'Class'}
            <select value={prefs.grade} onChange={e => void saveProfile({ grade: Number(e.target.value) })} data-testid="profile-grade">
              {[6, 7, 8, 9, 10, 11, 12].map(g => <option key={g} value={g}>{bn ? `${num(lang, g)}ম` : g}</option>)}
            </select>
          </label>
          <label>{bn ? 'SSC সাল' : 'SSC year'}
            <select value={prefs.examYear} onChange={e => update({ examYear: Number(e.target.value) })}>
              {[2026, 2027, 2028, 2029, 2030].map(y => <option key={y} value={y}>{num(lang, y)}</option>)}
            </select>
          </label>
        </div>
        {busy === 'save' && <small className="ai-hint">{bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…'}</small>}
      </div>

      <h3 className="group-title">{bn ? 'অ্যাপ সেটিংস' : 'App settings'}</h3>
      <div className="form-card">
        <div className="setting-row"><span>{bn ? 'ভাষা' : 'Language'}</span>
          <div className="seg" role="radiogroup">
            <button role="radio" aria-checked={lang === 'bn'} className={lang === 'bn' ? 'on' : ''} onClick={() => void saveProfile({ lang: 'bn' })}>বাংলা</button>
            <button role="radio" aria-checked={lang === 'en'} className={lang === 'en' ? 'on' : ''} onClick={() => void saveProfile({ lang: 'en' })}>English</button>
          </div></div>
        <div className="setting-row"><span>{bn ? 'থিম' : 'Theme'}</span>
          <div className="seg" role="radiogroup">
            {themes.map(t => <button key={t.id} role="radio" aria-checked={prefs.theme === t.id} className={prefs.theme === t.id ? 'on' : ''} onClick={() => update({ theme: t.id })} aria-label={bn ? t.bn : t.en}><t.icon size={15} /><span>{bn ? t.bn : t.en}</span></button>)}
          </div></div>
        <label className="setting-row switch"><span><Wifi size={16} /> {bn ? 'ডেটা সেভার' : 'Data saver'}<small>{bn ? 'ডাউনলোড করা কোর্স নিজে থেকে আপডেট হবে না' : 'Downloaded courses are not auto-refreshed'}</small></span>
          <input type="checkbox" role="switch" checked={prefs.dataSaver} onChange={e => update({ dataSaver: e.target.checked })} /></label>
      </div>

      {reviewer && (<>
        <h3 className="group-title">{bn ? 'শিক্ষক' : 'Teacher'}</h3>
        <div className="list-card"><button className="list-row" onClick={p.onOpenReview} data-testid="open-review-queue">
          <span className="list-icon"><ClipboardCheck size={18} /></span>
          <span className="list-text"><b>{bn ? 'রিভিউ কিউ' : 'Review queue'}</b><small>{bn ? 'AI খসড়া এক ট্যাপে অনুমোদন/বাতিল' : 'Approve or reject AI drafts in one tap'}</small></span><ChevronRight size={18} /></button></div>
      </>)}

      <h3 className="group-title">{bn ? 'আইনি তথ্য ও নীতিমালা' : 'Legal & policies'}</h3>
      <div className="list-card">
        {LEGAL_DOCS.map(d => (
          <button key={d.id} className="list-row" onClick={() => p.onOpenLegal(d.id)} data-testid={`profile-legal-${d.id}`}>
            <span className="list-icon"><FileText size={18} /></span>
            <span className="list-text"><b>{d.title[lang]}</b></span><ChevronRight size={18} /></button>))}
      </div>

      {userId && (<>
        <h3 className="group-title">{bn ? 'আমার ডেটা' : 'My data'}</h3>
        <div className="list-card">
          <button className="list-row" disabled={!!busy || !online} onClick={() => void exportData()} data-testid="export-data">
            <span className="list-icon"><Download size={18} /></span>
            <span className="list-text"><b>{bn ? 'আমার সব ডেটা ডাউনলোড' : 'Download all my data'}</b><small>{busy === 'export' ? (bn ? 'তৈরি হচ্ছে…' : 'Preparing…') : (bn ? 'JSON ফাইল — অগ্রগতি, কুইজ, AI চ্যাট' : 'JSON file — progress, quizzes, AI chats')}</small></span></button>
          <button className="list-row" disabled={!!busy || !online} onClick={() => void deleteAi()} data-testid="delete-ai">
            <span className="list-icon"><MessageSquareX size={18} /></span>
            <span className="list-text"><b>{bn ? 'AI চ্যাটের ইতিহাস মুছে ফেলো' : 'Delete AI chat history'}</b><small>{bn ? 'অ্যাকাউন্ট ও অগ্রগতি থাকবে' : 'Keeps your account and progress'}</small></span></button>
          <button className="list-row" onClick={() => void p.onSignOut()} data-testid="profile-signout">
            <span className="list-icon"><LogOut size={18} /></span><span className="list-text"><b>{bn ? 'সাইন আউট' : 'Sign out'}</b></span></button>
          <button className="list-row danger" disabled={!online} onClick={() => setDelOpen(true)} data-testid="delete-account">
            <span className="list-icon"><Trash2 size={18} /></span>
            <span className="list-text"><b>{bn ? 'অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলো' : 'Delete account permanently'}</b><small>{bn ? 'সব অগ্রগতি, XP ও চ্যাট মুছে যাবে' : 'Removes all progress, XP and chats'}</small></span></button>
        </div>
        {!online && <small className="ai-hint">{bn ? 'ডেটা ডাউনলোড বা মুছতে ইন্টারনেট লাগবে।' : 'Exporting or deleting needs internet.'}</small>}
      </>)}
      {err && <p className="friendly-error" role="alert">{err}</p>}
      <p className="ai-hint center">{bn ? `DIBASALA সংস্করণ ${num(lang, APP_VERSION)} · যোগাযোগ: ` : `DIBASALA version ${APP_VERSION} · Contact: `}<a href={`mailto:${CONTACT_EMAIL}`} lang="en">{CONTACT_EMAIL}</a></p>

      {delOpen && userEmail && <DeleteAccountSheet bn={bn} lang={lang} email={userEmail} onClose={() => setDelOpen(false)} toast={p.toast} />}
    </section>
  )
}

/** Two-step, re-authenticated, irreversible deletion. */
function DeleteAccountSheet({ bn, lang, email, onClose, toast }: { bn: boolean; lang: 'bn' | 'en'; email: string; onClose: () => void; toast: (m: string) => void }) {
  const [password, setPassword] = useState('')
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ready = password.length >= 6 && word === 'DELETE'

  const run = async () => {
    if (!supabase || !ready) return
    setBusy(true); setErr('')
    try {
      // 1) Fresh authentication event (the server requires one ≤15 minutes old).
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password })
      if (authErr) throw authErr
      // 2) Server-side irreversible delete (auth user + every cascading row).
      const { error } = await supabase.rpc('delete_my_account', { p_confirm: word })
      if (error) throw error
      // 3) The user no longer exists: drop the local session and every local trace.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      await wipeLocalData()
      toast(bn ? 'তোমার অ্যাকাউন্ট ও সব ডেটা মুছে ফেলা হয়েছে' : 'Your account and all data were deleted')
      setTimeout(() => { window.location.replace('/') }, 1200)
    } catch (e) {
      setErr(friendlyError(e, lang)); setBusy(false)
    }
  }

  return (
    <div className="ai-overlay" onClick={() => !busy && onClose()}>
      <section className="ai-sheet" role="dialog" aria-modal="true" aria-labelledby="del-title" onClick={e => e.stopPropagation()} data-testid="delete-sheet">
        <div className="ai-head"><ShieldAlert size={20} /><b id="del-title">{bn ? 'অ্যাকাউন্ট মুছে ফেলা' : 'Delete account'}</b></div>
        <p className="warn-box">{bn
          ? 'এটি ফেরানো যাবে না। তোমার অ্যাকাউন্ট, অগ্রগতি, XP, টোকেন, কুইজ ও AI চ্যাট সার্ভার থেকে সঙ্গে সঙ্গে মুছে যাবে; ব্যাকআপ থেকেও ৩০ দিনের মধ্যে মুছে যায়।'
          : 'This cannot be undone. Your account, progress, XP, tokens, quizzes and AI chats are deleted from the server immediately and from backups within 30 days.'}</p>
        <form className="auth-form" onSubmit={e => { e.preventDefault(); void run() }}>
          <label>{bn ? 'পাসওয়ার্ড দিয়ে নিশ্চিত করো' : 'Confirm with your password'}
            <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} data-testid="delete-password" /></label>
          <label>{bn ? 'নিশ্চিত করতে DELETE লেখো' : 'Type DELETE to confirm'}
            <input value={word} onChange={e => setWord(e.target.value.trim())} autoCapitalize="characters" autoComplete="off" spellCheck={false} lang="en" data-testid="delete-word" /></label>
          {err && <p className="friendly-error" role="alert">{err}</p>}
          <div className="btn-row">
            <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>{bn ? 'বাতিল' : 'Cancel'}</button>
            <button type="submit" className="btn danger" disabled={!ready || busy} data-testid="delete-confirm">{busy ? (bn ? 'মুছে ফেলা হচ্ছে…' : 'Deleting…') : (bn ? 'চিরতরে মুছে ফেলো' : 'Delete forever')}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
