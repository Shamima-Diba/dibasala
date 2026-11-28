import { describe, expect, it, afterEach, vi } from 'vitest'
import { AppError, bnDigits, classifyError, friendlyError, isNetworkFailure, num } from '../i18n'

afterEach(() => { vi.unstubAllGlobals() })

describe('digits', () => {
  it('converts every ASCII digit and keeps other text', () => {
    expect(bnDigits('0123456789')).toBe('০১২৩৪৫৬৭৮৯')
    expect(bnDigits('SSC 2027 · 45%')).toBe('SSC ২০২৭ · ৪৫%')
    expect(num('bn', 12)).toBe('১২')
    expect(num('en', 12)).toBe('12')
    expect(num(true, '3/5')).toBe('৩/৫')
  })
})

describe('friendlyError never leaks raw technical text', () => {
  const cases: [unknown, string][] = [
    [new TypeError('Failed to fetch'), 'network'],
    [{ message: 'NetworkError when attempting to fetch resource.' }, 'network'],
    [Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' }), 'timeout'],
    [{ message: '503 Service Unavailable', status: 503 }, 'busy'],
    [{ message: 'upstream', status: 502 }, 'busy'],
    [{ message: 'Daily AI limit reached (10 questions/day)', status: 429 }, 'ai_daily'],
    [{ message: 'Too many', status: 429 }, 'rate'],
    [{ message: 'JWT expired', code: 'PGRST301' }, 'session'],
    [{ message: 'permission denied for function x', code: '42501' }, 'forbidden'],
    [{ message: 'duplicate key value violates unique constraint', code: '23505' }, 'duplicate'],
    [{ message: 'Invalid login credentials', status: 400, code: 'invalid_credentials' }, 'invalid_login'],
    [{ message: 'Email not confirmed' }, 'email_unconfirmed'],
    [{ message: 'User already registered' }, 'user_exists'],
    [{ message: 'Password should be at least 8 characters', code: 'weak_password' }, 'weak_password'],
    [{ message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' }, 'rate'],
    [{ message: 'Question must contain 1–2000 characters', status: 400 }, 'too_long'],
    [{ message: 'AI provider request failed' }, 'ai_unavailable'],
    [new AppError('signin', 401), 'signin'],
    [new Error('weird internal failure xyz'), 'generic'],
    [null, 'generic'],
  ]
  it.each(cases)('%o → %s', (e, code) => {
    expect(classifyError(e)).toBe(code)
    const bn = friendlyError(e, 'bn'), en = friendlyError(e, 'en')
    for (const text of [bn, en]) {
      expect(text).not.toMatch(/\b(50\d|429|401|403|42501|23505|PGRST|JWT|TypeError|fetch|undefined|null)\b/i)
    }
    expect(bn).toMatch(/[\u0980-\u09FF]/)
    expect(bn).not.toMatch(/[0-9]/)
  })
  it('reports offline when the browser is offline', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(classifyError(new Error('anything'))).toBe('offline')
    expect(isNetworkFailure(new Error('anything'))).toBe(true)
  })
  it('server validation errors are not network failures (must not be queued)', () => {
    expect(isNetworkFailure({ message: 'permission denied', code: '42501' })).toBe(false)
    expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true)
  })
})

describe('account-rights errors', () => {
  it('maps the delete_my_account guards to clear messages', async () => {
    const { classifyError } = await import('../i18n')
    expect(classifyError({ code: '42501', message: 'reauth_required' })).toBe('reauth')
    expect(classifyError({ code: '22023', message: 'confirmation_mismatch' })).toBe('confirm_word')
    expect(classifyError({ code: '42501', message: 'reviewer role required' })).toBe('forbidden')
  })
})
