/**
 * Speech adapter: speech-to-text (STT) and text-to-speech (TTS).
 *
 * Why an adapter:
 *  - The Android app runs in a Capacitor WebView, which has NO Web Speech
 *    recognition. There we use the native Android SpeechRecognizer through
 *    @capacitor-community/speech-recognition (works offline when the phone has
 *    the English offline pack; otherwise Google's recogniser over the network).
 *  - In browsers we use (webkit)SpeechRecognition (Chrome/Edge/Safari).
 *  - Firefox and some low-end browsers have neither, so typing is ALWAYS
 *    available as a fallback; the feature never hard-depends on a microphone.
 *  - TTS uses speechSynthesis, which runs on-device in WebView and browsers.
 */
import { Capacitor } from '@capacitor/core'

export type SttEngine = 'native' | 'web' | 'none'
export type SttErrorCode = 'permission' | 'no_speech' | 'network' | 'unsupported' | 'aborted' | 'failed'
export class SttError extends Error {
  constructor(public code: SttErrorCode, message?: string) { super(message ?? code) }
}

type WebRecognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}

function webRecognitionCtor(): (new () => WebRecognition) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => WebRecognition; webkitSpeechRecognition?: new () => WebRecognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

let cachedEngine: SttEngine | null = null

/** Detect the best STT engine once per session. */
export async function detectStt(): Promise<SttEngine> {
  if (cachedEngine) return cachedEngine
  if (Capacitor.isNativePlatform()) {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
      const { available } = await SpeechRecognition.available()
      cachedEngine = available ? 'native' : 'none'
    } catch { cachedEngine = 'none' }
  } else {
    cachedEngine = webRecognitionCtor() ? 'web' : 'none'
  }
  return cachedEngine
}

export type ListenOptions = { lang?: string; onPartial?: (text: string) => void; signal?: AbortSignal; maxMs?: number }

/**
 * Listen for one utterance and resolve with the final transcript.
 * Rejects with SttError; abort via `signal` resolves with what was heard so far.
 */
export async function listenOnce(opts: ListenOptions = {}): Promise<string> {
  const engine = await detectStt()
  const lang = opts.lang ?? 'en-US'
  const maxMs = opts.maxMs ?? 15_000
  if (engine === 'none') throw new SttError('unsupported')

  if (engine === 'native') {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
    const perm = await SpeechRecognition.checkPermissions()
    if (perm.speechRecognition !== 'granted') {
      const req = await SpeechRecognition.requestPermissions()
      if (req.speechRecognition !== 'granted') throw new SttError('permission')
    }
    return new Promise<string>((resolve, reject) => {
      let last = ''
      let settled = false
      const handles: { remove: () => Promise<void> }[] = []
      const finish = (err?: SttError) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        void Promise.all(handles.map(h => h.remove().catch(() => undefined)))
        void SpeechRecognition.stop().catch(() => undefined)
        if (err && !last) reject(err); else resolve(last.trim())
      }
      const timer = setTimeout(() => finish(), maxMs)
      opts.signal?.addEventListener('abort', () => finish(), { once: true })
      void (async () => {
        handles.push(await SpeechRecognition.addListener('partialResults', d => {
          if (d.matches?.[0]) { last = d.matches[0]; opts.onPartial?.(last) }
        }))
        handles.push(await SpeechRecognition.addListener('listeningState', d => {
          if (d.status === 'stopped') setTimeout(() => finish(last ? undefined : new SttError('no_speech')), 250)
        }))
        try {
          const r = await SpeechRecognition.start({ language: lang, maxResults: 1, partialResults: true, popup: false })
          if (r?.matches?.[0]) { last = r.matches[0]; finish() }
        } catch (e) {
          const msg = String((e as Error)?.message ?? e).toLowerCase()
          finish(new SttError(msg.includes('permission') ? 'permission' : msg.includes('network') ? 'network' : msg.includes('match') ? 'no_speech' : 'failed', msg))
        }
      })()
    })
  }

  const Ctor = webRecognitionCtor()!
  return new Promise<string>((resolve, reject) => {
    const rec = new Ctor()
    rec.lang = lang
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    let finalText = ''
    let interim = ''
    let error: SttError | null = null
    const timer = setTimeout(() => rec.stop(), maxMs)
    opts.signal?.addEventListener('abort', () => rec.stop(), { once: true })
    rec.onresult = e => {
      interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finalText += r[0].transcript + ' '
        else interim += r[0].transcript
      }
      opts.onPartial?.((finalText + interim).trim())
    }
    rec.onerror = e => {
      const map: Record<string, SttErrorCode> = {
        'not-allowed': 'permission', 'service-not-allowed': 'permission', 'no-speech': 'no_speech',
        network: 'network', aborted: 'aborted', 'audio-capture': 'permission', 'language-not-supported': 'unsupported',
      }
      error = new SttError(map[e.error] ?? 'failed', e.error)
    }
    rec.onend = () => {
      clearTimeout(timer)
      const text = (finalText + interim).trim()
      if (text) resolve(text)
      else reject(error ?? new SttError('no_speech'))
    }
    try { rec.start() } catch (e) { clearTimeout(timer); reject(new SttError('failed', String(e))) }
  })
}

// ---------------------------------------------------------------- TTS

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis
  const now = synth.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise(resolve => {
    const done = () => resolve(synth.getVoices())
    synth.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1200)   // some Android WebViews never fire voiceschanged
  })
}

/** Prefer on-device English voices (zero data, works offline): en-GB/en-IN/en-US. */
export async function pickEnglishVoice(): Promise<SpeechSynthesisVoice | null> {
  if (!ttsSupported()) return null
  const voices = (await loadVoices()).filter(v => /^en[-_]/i.test(v.lang))
  if (!voices.length) return null
  const rank = (v: SpeechSynthesisVoice) =>
    (v.localService ? 0 : 10) + (['en-GB', 'en-IN', 'en-US'].indexOf(v.lang.replace('_', '-')) + 1 || 5)
  return [...voices].sort((a, b) => rank(a) - rank(b))[0]
}

/** Speak English text; resolves when finished (or immediately when unsupported). */
export async function speak(text: string, opts: { rate?: number } = {}): Promise<void> {
  if (!ttsSupported() || !text.trim()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const voice = await pickEnglishVoice()
  await new Promise<void>(resolve => {
    const u = new SpeechSynthesisUtterance(text.slice(0, 1000))
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? 'en-US'
    u.rate = Math.min(1.2, Math.max(0.5, opts.rate ?? 0.9))
    u.onend = () => resolve()
    u.onerror = () => resolve()
    // Guard against engines that never fire onend.
    setTimeout(resolve, Math.min(30_000, 2000 + text.length * 120))
    synth.speak(u)
  })
}

export function stopSpeaking(): void {
  if (ttsSupported()) window.speechSynthesis.cancel()
}

export function sttErrorMessage(code: SttErrorCode, bn: boolean): string {
  const m: Record<SttErrorCode, [string, string]> = {
    permission: ['মাইক্রোফোনের অনুমতি দাও, অথবা টাইপ করে উত্তর দাও।', 'Allow the microphone, or type your answer.'],
    no_speech: ['কিছু শোনা যায়নি — আবার বলো, একটু জোরে।', 'Nothing heard — try again, a bit louder.'],
    network: ['ভয়েস চিনতে ইন্টারনেট লাগছে। টাইপ করে উত্তর দাও।', 'Voice recognition needs internet here. Please type.'],
    unsupported: ['এই ব্রাউজারে ভয়েস ইনপুট নেই — টাইপ করো, অথবা Chrome/অ্যাপ ব্যবহার করো।', 'Voice input is not available here — type, or use Chrome / the app.'],
    aborted: ['থামানো হয়েছে।', 'Stopped.'],
    failed: ['ভয়েস ইনপুট কাজ করেনি — টাইপ করে চেষ্টা করো।', 'Voice input failed — please type.'],
  }
  return m[code][bn ? 0 : 1]
}
