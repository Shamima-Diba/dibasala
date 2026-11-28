import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The Supabase client is replaced with a recorder so the component's real
// timing logic (undo window, flush on close, failure rollback) is exercised.
const rpc = vi.fn()
vi.mock('../../../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))

import { REJECT_REASONS, ReviewQueue, UNDO_MS, rejectNote } from '../ReviewQueue'

const draft = (id: string) => ({
  id, subject: 'physics', generator_model: 'g', verifier_model: 'v', created_at: '2026-11-29',
  payload: { prompt_bn: `প্রশ্ন ${id}`, options: ['এক', 'দুই', 'তিন', 'চার'], correct_index: 1, explanation_bn: 'কারণ ব্যাখ্যা' },
})

beforeEach(() => {
  vi.useFakeTimers()
  rpc.mockReset()
  rpc.mockImplementation(async (name: string) => name === 'list_content_drafts'
    ? { data: [draft('a'), draft('b')], error: null }
    : { data: { status: 'ok' }, error: null })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve() }) }
const reviewCalls = () => rpc.mock.calls.filter(c => c[0] === 'review_content_draft')

describe('rejectNote', () => {
  it('stores code + Bangla label + optional note, capped at 500', () => {
    expect(rejectNote('wrong_answer', '')).toBe('wrong_answer: ভুল উত্তর')
    expect(rejectNote('unclear', '  বিকল্প  গ মিলছে না ')).toBe('unclear: অস্পষ্ট — বিকল্প গ মিলছে না')
    expect(rejectNote('duplicate', 'x'.repeat(900)).length).toBe(500)
    expect(REJECT_REASONS.map(r => r.code)).toEqual(['wrong_answer', 'unclear', 'off_syllabus', 'duplicate'])
  })
})

describe('ReviewQueue', () => {
  it('approves with one tap after the undo window, highlighting the correct option', async () => {
    render(<ReviewQueue bn />)
    await flush()
    expect(screen.getAllByTestId('adm-draft')).toHaveLength(2)
    expect(document.querySelector('.rq-options li.correct')?.textContent).toContain('দুই')
    fireEvent.click(screen.getAllByTestId('rq-approve')[0])
    expect(screen.getAllByTestId('adm-draft')).toHaveLength(1)
    expect(reviewCalls()).toHaveLength(0)               // not sent yet
    await act(async () => { vi.advanceTimersByTime(UNDO_MS) })
    await flush()
    expect(reviewCalls()).toEqual([['review_content_draft', { p_id: 'a', p_approve: true, p_note: null, p_payload: null }]])
  })

  it('undo restores the card and never calls the server', async () => {
    render(<ReviewQueue bn />)
    await flush()
    fireEvent.click(screen.getAllByTestId('rq-approve')[0])
    fireEvent.click(screen.getByText('ফিরিয়ে নাও'))
    expect(screen.getAllByTestId('adm-draft')).toHaveLength(2)
    await act(async () => { vi.advanceTimersByTime(UNDO_MS * 2) })
    expect(reviewCalls()).toHaveLength(0)
  })

  it('rejects via a reason chip; a second decision commits the first immediately', async () => {
    render(<ReviewQueue bn />)
    await flush()
    fireEvent.click(screen.getAllByTestId('rq-reject')[0])
    fireEvent.click(screen.getByTestId('rq-reason-off_syllabus'))
    fireEvent.click(screen.getAllByTestId('rq-approve')[0])
    await flush()
    expect(reviewCalls()[0]).toEqual(['review_content_draft', { p_id: 'a', p_approve: false, p_note: 'off_syllabus: সিলেবাসের বাইরে', p_payload: null }])
    expect(reviewCalls()).toHaveLength(1)
  })

  it('flushes a pending decision on unmount instead of dropping it', async () => {
    const { unmount } = render(<ReviewQueue bn />)
    await flush()
    fireEvent.click(screen.getAllByTestId('rq-approve')[0])
    unmount()
    await flush()
    expect(reviewCalls()).toHaveLength(1)
  })

  it('puts the card back with a friendly Bangla message when the server fails', async () => {
    rpc.mockImplementation(async (name: string) => name === 'list_content_drafts'
      ? { data: [draft('a')], error: null }
      : { data: null, error: { message: 'invalid payload: options', code: '22023' } })
    render(<ReviewQueue bn />)
    await flush()
    fireEvent.click(screen.getByTestId('rq-approve'))
    await act(async () => { vi.advanceTimersByTime(UNDO_MS) })
    await flush()
    expect(screen.getAllByTestId('adm-draft')).toHaveLength(1)
    const alert = screen.getByRole('alert').textContent ?? ''
    expect(alert).not.toMatch(/invalid payload|22023/)
    expect(alert).toMatch(/[\u0980-\u09FF]/)
  })

  it('shows a friendly message (not the raw error) to non-reviewers', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'reviewer role required', code: '42501' } })
    render(<ReviewQueue bn />)
    await flush()
    expect(screen.getByRole('alert').textContent).not.toMatch(/reviewer role required/)
  })
})
