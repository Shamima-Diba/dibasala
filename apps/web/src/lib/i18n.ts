/**
 * Language helpers shared by every screen.
 *
 * - `bnDigits` / `num`: Bangla digits (০–৯) wherever Bangla text is shown.
 * - `friendlyError`: the ONLY way a failure reaches the learner. Raw technical
 *   strings ("503 Service Unavailable", "TypeError: Failed to fetch", Postgres
 *   messages, JWT errors) are never shown; every failure maps to a short,
 *   actionable Bangla/English sentence. Unknown errors get a generic
 *   "try again" message instead of leaking internals.
 */

export type Lang = 'bn' | 'en'

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

/** Replace ASCII digits with Bangla digits; everything else is untouched. */
export function bnDigits(n: number | string): string {
  return String(n).replace(/\d/g, d => BN_DIGITS[Number(d)])
}

/** Locale-aware number for display: Bangla digits in bn, plain in en. */
export function num(lang: Lang | boolean, n: number | string): string {
  const bn = typeof lang === 'boolean' ? lang : lang === 'bn'
  return bn ? bnDigits(n) : String(n)
}

/** An error with a stable machine code (set by our own clients). */
export class AppError extends Error {
  constructor(public code: string, public status = 0) { super(code) }
}

type Pair = readonly [bn: string, en: string]

const MESSAGES: Record<string, Pair> = {
  offline: ['ইন্টারনেট সংযোগ নেই। নেট ফিরলে আবার চেষ্টা করো — ডাউনলোড করা পাঠ অফলাইনেও পড়া যায়।', 'You are offline. Try again when you are back online — downloaded lessons still work.'],
  network: ['সংযোগ দুর্বল, সার্ভারে পৌঁছানো যায়নি। একটু পরে আবার চেষ্টা করো।', 'Weak connection — could not reach the server. Please try again shortly.'],
  timeout: ['নেট খুব ধীর, উত্তর আসতে দেরি হচ্ছে। আবার চেষ্টা করো।', 'The connection is slow and the request timed out. Please try again.'],
  busy: ['সার্ভার এখন ব্যস্ত। কয়েক মিনিট পরে আবার চেষ্টা করো।', 'The service is busy right now. Please try again in a few minutes.'],
  rate: ['খুব দ্রুত অনেকবার চেষ্টা হয়েছে। একটু অপেক্ষা করে আবার করো।', 'Too many attempts in a short time. Please wait a moment and retry.'],
  ai_daily: ['আজকের ১০টি বিনামূল্যের AI প্রশ্ন শেষ। কাল আবার জিজ্ঞাসা করো — ততক্ষণ পাঠ ও কুইজ চালু আছে।', "You've used today's 10 free AI questions. Ask again tomorrow — lessons and quizzes still work."],
  ai_unavailable: ['AI টিউটর এই মুহূর্তে সাড়া দিচ্ছে না। একটু পরে আবার চেষ্টা করো।', 'The AI tutor is not responding right now. Please try again later.'],
  too_long: ['প্রশ্নটি অনেক বড়। ছোট করে (২০০০ অক্ষরের মধ্যে) আবার লেখো।', 'Your question is too long. Please shorten it (under 2000 characters).'],
  signin: ['এই কাজের জন্য আগে সাইন ইন করো।', 'Please sign in first.'],
  session: ['তোমার সাইন-ইন মেয়াদ শেষ হয়েছে। আবার সাইন ইন করো।', 'Your session has expired. Please sign in again.'],
  forbidden: ['এই কাজের অনুমতি তোমার অ্যাকাউন্টে নেই।', "Your account doesn't have permission for this."],
  not_found: ['খুঁজে পাওয়া যায়নি — হয়তো সরিয়ে ফেলা হয়েছে।', 'Not found — it may have been removed.'],
  invalid_login: ['ইমেইল বা পাসওয়ার্ড মেলেনি। আবার দেখে লেখো।', 'Email or password is incorrect.'],
  email_unconfirmed: ['ইমেইল এখনো যাচাই হয়নি। ইনবক্সে (স্প্যামেও) পাঠানো লিংকে ট্যাপ করো।', 'Your email is not verified yet. Tap the link we sent (check spam too).'],
  user_exists: ['এই ইমেইলে আগেই অ্যাকাউন্ট আছে। সাইন ইন করো।', 'An account already exists for this email. Please sign in.'],
  weak_password: ['পাসওয়ার্ড দুর্বল। অন্তত ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে দাও।', 'Password is too weak. Use at least 8 characters with letters and numbers.'],
  invalid_email: ['ইমেইল ঠিকানাটি সঠিক নয়।', 'That email address is not valid.'],
  duplicate: ['এটি আগেই সংরক্ষিত আছে।', 'This is already saved.'],
  storage: ['ফোনে জায়গা কম বা ব্রাউজার স্টোরেজ বন্ধ। কিছু জায়গা খালি করে আবার চেষ্টা করো।', 'Phone storage is full or disabled. Free some space and try again.'],
  not_configured: ['অ্যাপটি এখন সার্ভারের সাথে যুক্ত হতে পারছে না। পরে আবার চেষ্টা করো।', 'The app cannot reach its server right now. Please try again later.'],
  reauth: ['নিরাপত্তার জন্য আবার পাসওয়ার্ড দিয়ে নিশ্চিত করো।', 'For your security, confirm with your password again.'],
  confirm_word: ['নিশ্চিত করতে বড় হাতে DELETE লেখো।', 'Type DELETE in capitals to confirm.'],
  generic: ['কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।', 'Something went wrong. Please try again.'],
}

/** Message for a known code (used by components that already know the cause). */
export function message(code: keyof typeof MESSAGES | string, lang: Lang | boolean): string {
  const bn = typeof lang === 'boolean' ? lang : lang === 'bn'
  const pair = MESSAGES[code] ?? MESSAGES.generic
  return pair[bn ? 0 : 1]
}

/**
 * Classify any thrown value / Supabase error / fetch failure into a code.
 * Exported for tests; UI code should call `friendlyError`.
 */
export function classifyError(e: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline'
  if (e == null) return 'generic'
  const err = e as { name?: string; message?: string; code?: string | number; status?: number; error?: string }
  if (e instanceof AppError && MESSAGES[e.code]) return e.code
  const name = err.name ?? ''
  const msg = String(err.message ?? err.error ?? (typeof e === 'string' ? e : ''))
  const code = err.code === undefined ? '' : String(err.code)
  const status = typeof err.status === 'number' ? err.status : 0

  if (name === 'AbortError' || /timed? ?out|timeout/i.test(msg) || code === '57014') return 'timeout'
  if (name === 'QuotaExceededError' || /quota|IndexedDB|storage/i.test(msg) && !/rate/i.test(msg)) return 'storage'
  // Supabase Auth (stable error codes first, then message fallbacks).
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'invalid_login'
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return 'email_unconfirmed'
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already exists/i.test(msg)) return 'user_exists'
  if (code === 'weak_password' || /password should|weak password|pwned/i.test(msg)) return 'weak_password'
  if (code === 'email_address_invalid' || /invalid.*email|email.*invalid/i.test(msg)) return 'invalid_email'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit/i.test(msg)) return 'rate'
  // Our edge-function / RPC semantics.
  if (/reauth_required/i.test(msg)) return 'reauth'
  if (/confirmation_mismatch/i.test(msg)) return 'confirm_word'
  if (/daily ai limit|user_limit|global_limit/i.test(msg)) return 'ai_daily'
  if (/1.?2000 characters|too large|too long/i.test(msg) || status === 413) return 'too_long'
  if (/sign in required|sign in/i.test(msg) && status !== 403) return 'signin'
  if (/jwt|invalid session|session.*(expired|missing)|refresh token/i.test(msg) || code === 'PGRST301' || status === 401) return 'session'
  if (code === '42501' || status === 403 || /permission denied|not allowed|reviewer/i.test(msg)) return 'forbidden'
  if (code === '23505') return 'duplicate'
  if (code === 'PGRST116' || status === 404) return 'not_found'
  if (/busy|overloaded|capacity/i.test(msg)) return 'busy'
  if (status === 429) return 'rate'
  if (/AI (service|provider)|no answer was returned/i.test(msg)) return 'ai_unavailable'
  if (status >= 500 || /service unavailable|bad gateway|gateway/i.test(msg)) return 'busy'
  if (e instanceof TypeError || /failed to fetch|networkerror|load failed|network ?error|fetch failed|ERR_/i.test(msg)) return 'network'
  if (/not configured/i.test(msg)) return 'not_configured'
  return 'generic'
}

/** The learner-facing message for any failure. Never returns raw error text. */
export function friendlyError(e: unknown, lang: Lang | boolean): string {
  return message(classifyError(e), lang)
}

/** True when the failure is transport-level (safe to queue for offline replay). */
export function isNetworkFailure(e: unknown): boolean {
  const c = classifyError(e)
  return c === 'offline' || c === 'network' || c === 'timeout'
}
