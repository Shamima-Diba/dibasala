/**
 * Install-to-home-screen prompt (Android Chrome `beforeinstallprompt`) and
 * "new version available" prompt from the service worker. Both are
 * dismissible and never block learning.
 */
import { useEffect, useState } from 'react'
import { Download, RefreshCw, X } from 'lucide-react'
import { PWA_UPDATE_EVENT, updateApp } from '../lib/pwa'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export function PwaPrompts({ lang }: { lang: 'bn' | 'en' }) {
  const bn = lang === 'bn'
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [updateReady, setUpdateReady] = useState(false)
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem('dibasala-install-dismissed') === '1' } catch { return false } })

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvent(e as InstallEvent) }
    const onUpdate = () => setUpdateReady(true)
    const onInstalled = () => setInstallEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener(PWA_UPDATE_EVENT, onUpdate)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener(PWA_UPDATE_EVENT, onUpdate)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (updateReady) return (
    <div className="toast" role="status" style={{ bottom: 80 }}>
      <RefreshCw size={16} />{bn ? 'DIBASALA-র নতুন সংস্করণ প্রস্তুত' : 'A new DIBASALA version is ready'}
      <button onClick={() => { void updateApp() }} style={{ color: '#a99afc', fontWeight: 700 }}>{bn ? 'আপডেট' : 'Update'}</button>
      <button onClick={() => setUpdateReady(false)} aria-label="Dismiss"><X size={14} /></button>
    </div>)
  if (!installEvent || dismissed) return null
  return (
    <div className="toast" role="status" style={{ bottom: 80 }}>
      <Download size={16} />{bn ? 'ফোনে অ্যাপ হিসেবে ইনস্টল করো — অফলাইনেও খুলবে' : 'Install as an app — opens offline too'}
      <button style={{ color: '#a99afc', fontWeight: 700 }} onClick={async () => { await installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null) }}>{bn ? 'ইনস্টল' : 'Install'}</button>
      <button aria-label="Dismiss" onClick={() => { setDismissed(true); try { localStorage.setItem('dibasala-install-dismissed', '1') } catch { /* ignore */ } }}><X size={14} /></button>
    </div>)
}
