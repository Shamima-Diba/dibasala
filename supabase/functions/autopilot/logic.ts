/**
 * Pure, side-effect-free helpers for the autopilot (unit-tested with
 * `deno test supabase/functions/autopilot/logic_test.ts`).
 */
/** Parses "models/gemini-3.5-flash-lite" -> { version: [3,5], tier: 'flash-lite' }. */
export function parseModel(name: string): { id: string; version: number[]; tier: 'flash' | 'flash-lite' } | null {
  const id = name.replace(/^models\//, '');
  // Stable releases only: no -preview/-exp/-latest/dated or tuned variants.
  const m = /^gemini-(\d+(?:\.\d+)?)-(flash|flash-lite)$/.exec(id);
  if (!m) return null;
  return { id, version: m[1].split('.').map(Number), tier: m[2] as 'flash' | 'flash-lite' };
}

const cmpVersion = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (b[i] ?? 0) - (a[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
};

/** Chat prefers Flash-Lite (cheapest, largest free quota); research prefers Flash. */
export function rankModels(names: string[], prefer: 'flash' | 'flash-lite'): string[] {
  const parsed = names.map(parseModel).filter((x): x is NonNullable<ReturnType<typeof parseModel>> => x !== null);
  return parsed
    .sort((a, b) => (a.tier === prefer ? 0 : 1) - (b.tier === prefer ? 0 : 1) || cmpVersion(a.version, b.version))
    .map((x) => x.id);
}


export type LinkVerdict = 'ok' | 'dead' | 'inconclusive';

/** Maps an HTTP status (or a thrown error) to a verdict. Pure; unit-tested. */
export function classify(status: number | null, error?: unknown): LinkVerdict {
  if (status === null) {
    // Timeouts are inconclusive (slow rural-hosted or overloaded sites);
    // DNS/connection failures mean the host is gone.
    const name = (error as { name?: string })?.name ?? '';
    return name === 'TimeoutError' || name === 'AbortError' ? 'inconclusive' : 'dead';
  }
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'dead';
  return 'inconclusive';
}

export function wikipediaApiUrl(url: string): string | null {
  const m = /^https:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/.exec(url);
  if (!m) return null;
  const title = decodeURIComponent(m[2].split('#')[0]);
  return `https://${m[1]}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`;
}


export type Mcq = { prompt_bn: string; prompt_en?: string; options: string[]; correct_index: number; explanation_bn: string };

/** Mirrors private.mcq_payload_problem(); returns null when the MCQ is acceptable. */
export function mcqProblem(q: unknown): string | null {
  if (!q || typeof q !== 'object') return 'not an object';
  const m = q as Record<string, unknown>;
  if (typeof m.prompt_bn !== 'string' || m.prompt_bn.trim().length < 5 || m.prompt_bn.length > 600) return 'prompt_bn';
  if (m.prompt_en !== undefined && m.prompt_en !== null && (typeof m.prompt_en !== 'string' || m.prompt_en.length > 600)) return 'prompt_en';
  if (!Array.isArray(m.options) || m.options.length !== 4) return 'options must be 4';
  const seen = new Set<string>();
  for (const o of m.options) {
    if (typeof o !== 'string') return 'option type';
    const t = o.trim().toLowerCase();
    if (t.length < 1 || t.length > 200) return 'option length';
    if (seen.has(t)) return 'duplicate option';
    seen.add(t);
  }
  if (!Number.isInteger(m.correct_index) || (m.correct_index as number) < 0 || (m.correct_index as number) > 3) return 'correct_index';
  if (typeof m.explanation_bn !== 'string' || m.explanation_bn.trim().length < 5 || m.explanation_bn.length > 1000) return 'explanation_bn';
  return null;
}

/** Normalises a prompt for duplicate detection (digits, spacing, punctuation). */
export const normPrompt = (s: string) => s.toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();

