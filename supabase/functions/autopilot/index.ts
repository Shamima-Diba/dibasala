/**
 * dibasala autopilot — Supabase Edge Function (verify_jwt = false).
 *
 * Called only by pg_cron through pg_net (see migration 20261129200000):
 *   POST { task: 'models' | 'links' | 'content' }
 *   header x-autopilot-key: <secret generated inside the database>
 *
 * Tasks
 *  models  List Gemini models, rank stable Flash/Flash-Lite releases newest
 *          first, probe each with a 1-token call, and record the first that
 *          answers in app_runtime_config (ai.model.chat / ai.model.research).
 *          dibashala-ai and ai-tutor read it, so a retired model heals itself.
 *  links   Re-check the oldest chapter links and free resources. Only a
 *          definite failure (404/410, DNS/connection error) counts; 401/403/
 *          429/5xx/timeouts are "inconclusive" because many education sites
 *          block bots. Three definite failures in a row hide a link; a later
 *          success brings it back.
 *  content Generate a small batch of admission MCQs for the thinnest subject,
 *          have a second, independent call answer them WITHOUT the key, and
 *          keep only questions where both agree. Survivors go to the teacher
 *          review queue (content_drafts). Nothing is ever auto-published.
 *
 * Every run is logged in autopilot_runs; public.system_health() summarises
 * them for the app and the GitHub "autopilot-watch" workflow.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { classify, mcqProblem, normPrompt, rankModels, wikipediaApiUrl, type LinkVerdict, type Mcq } from './logic.ts';

// Untyped client: the schema isn't generated for edge functions.
// deno-lint-ignore no-explicit-any
type Admin = any;
type Task = 'models' | 'links' | 'content';
type RunResult = { status: 'ok' | 'partial' | 'failed'; detail: Record<string, unknown> };

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const UA = 'dibasala-autopilot/1.0 (+https://dibasala.vercel.app; free education app for Bangladesh)';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// ---------------------------------------------------------------- models

/** Probe a model with a 1-token-ish call. Returns the HTTP status (0 = network/timeout). */
async function probe(key: string, model: string): Promise<number> {
  try {
    const r = await fetch(`${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      // No tiny maxOutputTokens: thinking models can spend it all on thoughts.
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }] }),
      signal: AbortSignal.timeout(20000),
    });
    await r.body?.cancel();
    return r.status;
  } catch { return 0; }
}

async function taskModels(admin: Admin, key: string): Promise<RunResult> {
  const res = await fetch(`${GEMINI}/models?pageSize=1000`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) return { status: 'failed', detail: { list_status: res.status } };
  // deno-lint-ignore no-explicit-any
  const body: any = await res.json();
  const names: string[] = (body.models ?? [])
    // deno-lint-ignore no-explicit-any
    .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    // deno-lint-ignore no-explicit-any
    .map((m: any) => String(m.name));
  const detail: Record<string, unknown> = { listed: names.length };
  let chosen = 0;
  for (const [role, prefer] of [['chat', 'flash-lite'], ['research', 'flash']] as const) {
    const ranked = rankModels(names, prefer).slice(0, 4);
    let picked: string | null = null;
    const probes: Record<string, number> = {};
    for (const m of ranked) { probes[m] = await probe(key, m); if (probes[m] === 200) { picked = m; break; } }
    detail[role] = { candidates: ranked, picked, probes };
    if (!picked) continue;   // keep yesterday's working value rather than guessing
    const { error } = await admin.from('app_runtime_config').upsert({
      key: `ai.model.${role}`, value: { model: picked, probed_at: new Date().toISOString(), candidates: ranked },
      updated_at: new Date().toISOString(), updated_by: 'autopilot',
    });
    if (error) detail[`${role}_error`] = error.message; else chosen++;
  }
  return { status: chosen === 2 ? 'ok' : chosen === 1 ? 'partial' : 'failed', detail };
}

// ----------------------------------------------------------------- links

async function check(url: string, mode: string): Promise<{ status: number | null; verdict: LinkVerdict }> {
  const target = mode === 'wikipedia' ? wikipediaApiUrl(url) ?? url : url;
  try {
    const r = await fetch(target, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
    await r.body?.cancel();
    return { status: r.status, verdict: classify(r.status) };
  } catch (e) {
    return { status: null, verdict: classify(null, e) };
  }
}

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

async function taskLinks(admin: Admin): Promise<RunResult> {
  const counts = { checked: 0, ok: 0, dead: 0, inconclusive: 0, hidden: 0, restored: 0, errors: 0 };
  for (const table of ['chapter_global_links', 'free_resources'] as const) {
    const { data, error } = await admin.from(table).select('id,url,check_mode,fail_count,active')
      .neq('check_mode', 'manual').order('last_checked_at', { ascending: true, nullsFirst: true })
      .limit(table === 'chapter_global_links' ? 60 : 20);
    if (error) { counts.errors++; continue; }
    // deno-lint-ignore no-explicit-any
    const rows = (data ?? []) as any[];
    const results = await pool(rows, 10, (r) => check(r.url, r.check_mode));
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], { status, verdict } = results[i];
      counts.checked++; counts[verdict]++;
      const patch: Record<string, unknown> = { last_status: status, last_checked_at: new Date().toISOString() };
      if (verdict === 'ok') {
        patch.fail_count = 0;
        if (!r.active) { patch.active = true; counts.restored++; }
      } else if (verdict === 'dead') {
        patch.fail_count = r.fail_count + 1;
        if (r.fail_count + 1 >= 3 && r.active) { patch.active = false; counts.hidden++; }
      }
      const { error: upErr } = await admin.from(table).update(patch).eq('id', r.id);
      if (upErr) counts.errors++;
    }
  }
  return { status: counts.errors ? 'partial' : 'ok', detail: counts };
}

// --------------------------------------------------------------- content

const SUBJECTS = ['physics', 'chemistry', 'biology', 'math', 'english', 'gk'] as const;
const SUBJECT_BRIEF: Record<string, string> = {
  physics: 'HSC/SSC Physics (NCTB Bangladesh): motion, force, work-energy, waves, optics, electricity, magnetism, modern physics',
  chemistry: 'HSC/SSC Chemistry (NCTB Bangladesh): atomic structure, periodic table, bonding, mole concept, acids-bases, organic basics',
  biology: 'HSC/SSC Biology (NCTB Bangladesh): cell, genetics, human physiology, plant physiology, ecology',
  math: 'HSC/SSC Mathematics (NCTB Bangladesh): algebra, trigonometry, coordinate geometry, calculus basics, probability',
  english: 'English grammar and vocabulary as tested in Bangladeshi university admission tests',
  gk: 'Stable, well-documented general knowledge about Bangladesh (history, geography, constitution). Avoid anything that changes over time (office holders, records, statistics).',
};

async function gemini(key: string, model: string, prompt: string, schema: unknown, temperature: number) {
  const r = await fetch(`${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens: 4000, responseMimeType: 'application/json', responseSchema: schema },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) { await r.body?.cancel(); throw new Error(`gemini ${r.status}`); }
  // deno-lint-ignore no-explicit-any
  const body: any = await r.json();
  const text = (body?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  return JSON.parse(text);
}

async function taskContent(admin: Admin, key: string): Promise<RunResult> {
  const { count: pending } = await admin.from('content_drafts').select('id', { count: 'exact', head: true }).eq('status', 'pending_review');
  // Don't spend free quota piling up drafts nobody is reviewing.
  if ((pending ?? 0) >= 150) return { status: 'ok', detail: { skipped: 'review backlog', pending } };

  const { data: bank, error } = await admin.from('admission_questions').select('subject,prompt_bn').eq('status', 'published');
  if (error) return { status: 'failed', detail: { error: error.message } };
  const { data: drafts } = await admin.from('content_drafts').select('subject,payload').eq('status', 'pending_review');
  const per = new Map<string, number>(SUBJECTS.map((s) => [s, 0]));
  const seen = new Set<string>();
  for (const q of bank ?? []) { per.set(q.subject, (per.get(q.subject) ?? 0) + 1); seen.add(normPrompt(q.prompt_bn)); }
  // deno-lint-ignore no-explicit-any
  for (const d of (drafts ?? []) as any[]) { per.set(d.subject, (per.get(d.subject) ?? 0) + 1); if (d.payload?.prompt_bn) seen.add(normPrompt(d.payload.prompt_bn)); }
  const subject = [...per.entries()].sort((a, b) => a[1] - b[1])[0][0];

  const { data: cfg } = await admin.from('app_runtime_config').select('key,value').in('key', ['ai.model.research', 'ai.model.chat']);
  const cfgMap = new Map<string, string>();
  for (const r of (cfg ?? []) as { key: string; value: { model?: unknown } }[]) {
    const m = typeof r.value?.model === 'string' ? r.value.model.trim() : '';
    if (/^gemini-[a-z0-9.-]{1,60}$/.test(m)) cfgMap.set(r.key, m);
  }
  const genModel: string = cfgMap.get('ai.model.research') || cfgMap.get('ai.model.chat') || Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash-lite';
  const verModel: string = cfgMap.get('ai.model.chat') || genModel;

  const mcqSchema = {
    type: 'ARRAY',
    items: {
      type: 'OBJECT',
      properties: {
        prompt_bn: { type: 'STRING' }, prompt_en: { type: 'STRING' },
        options: { type: 'ARRAY', items: { type: 'STRING' } },
        correct_index: { type: 'INTEGER' }, explanation_bn: { type: 'STRING' },
      },
      required: ['prompt_bn', 'options', 'correct_index', 'explanation_bn'],
    },
  };
  const generated = await gemini(key, genModel, [
    `Write 5 multiple-choice questions for Bangladeshi university admission practice. Topic area: ${SUBJECT_BRIEF[subject]}.`,
    'Rules: exactly 4 options, exactly one unambiguously correct; facts must be textbook-standard and not time-sensitive;',
    'numeric questions must have a single exact answer; prompt_bn in clear Bangla (keep English for English-grammar items);',
    'explanation_bn: 1-2 sentences in Bangla showing why the answer is correct. Vary the correct position.',
  ].join(' '), mcqSchema, 0.7);
  const candidates: Mcq[] = (Array.isArray(generated) ? generated : []).filter((q) => mcqProblem(q) === null)
    .filter((q: Mcq) => !seen.has(normPrompt(q.prompt_bn))).slice(0, 5);
  if (candidates.length === 0) return { status: 'partial', detail: { subject, generated: 0 } };

  // Independent verification: the verifier never sees the proposed key.
  const verifySchema = {
    type: 'ARRAY',
    items: { type: 'OBJECT', properties: { answer_index: { type: 'INTEGER' }, valid: { type: 'BOOLEAN' } }, required: ['answer_index', 'valid'] },
  };
  const sheet = candidates.map((q, i) => `${i + 1}. ${q.prompt_bn}\n${q.options.map((o, j) => `  ${j}) ${o}`).join('\n')}`).join('\n\n');
  const verdicts = await gemini(key, verModel, [
    'You are a strict exam checker. For each question below, give the 0-based index of the single correct option.',
    'Set valid=false if the question is ambiguous, has more than one correct option, has none, or relies on facts that may be outdated.',
    `Return exactly ${candidates.length} items in order.\n\n${sheet}`,
  ].join(' '), verifySchema, 0);

  const accepted = candidates.filter((q, i) => {
    const v = Array.isArray(verdicts) ? verdicts[i] : null;
    return v && v.valid === true && v.answer_index === q.correct_index;
  });
  if (accepted.length) {
    const { error: insErr } = await admin.from('content_drafts').insert(accepted.map((q) => ({
      kind: 'admission_mcq', subject, generator_model: genModel, verifier_model: verModel,
      payload: { prompt_bn: q.prompt_bn.trim(), prompt_en: q.prompt_en?.trim() || null, options: q.options.map((o) => o.trim()),
                 correct_index: q.correct_index, explanation_bn: q.explanation_bn.trim() },
    })));
    if (insErr) return { status: 'failed', detail: { subject, error: insErr.message } };
  }
  return { status: 'ok', detail: { subject, generated: candidates.length, agreed: accepted.length, rejected: candidates.length - accepted.length } };
}

// ---------------------------------------------------------------- server

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  if (!supabaseUrl || !serviceKey) return json({ error: 'not configured' }, 503);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const presented = req.headers.get('x-autopilot-key') ?? '';
  if (presented.length !== 64) return json({ error: 'forbidden' }, 403);
  const { data: valid, error: keyErr } = await admin.rpc('autopilot_verify_key', { p_key: presented });
  if (keyErr || valid !== true) return json({ error: 'forbidden' }, 403);

  let task: Task;
  try {
    const raw = await req.text();
    if (raw.length > 1024) return json({ error: 'payload too large' }, 413);
    task = JSON.parse(raw).task;
  } catch { return json({ error: 'invalid json' }, 400); }
  if (task !== 'models' && task !== 'links' && task !== 'content') return json({ error: 'unknown task' }, 400);
  if (task !== 'links' && !geminiKey) return json({ error: 'GEMINI_API_KEY missing' }, 503);

  const { data: run } = await admin.from('autopilot_runs').insert({ task }).select('id').single();
  let result: RunResult;
  try {
    result = task === 'models' ? await taskModels(admin, geminiKey)
      : task === 'links' ? await taskLinks(admin)
      : await taskContent(admin, geminiKey);
  } catch (e) {
    result = { status: 'failed', detail: { error: String((e as Error)?.message ?? e).slice(0, 300) } };
  }
  if (run?.id) {
    await admin.from('autopilot_runs').update({ status: result.status, detail: result.detail, finished_at: new Date().toISOString() }).eq('id', run.id);
  }
  console.log(`autopilot ${task}: ${result.status} ${JSON.stringify(result.detail).slice(0, 500)}`);
  return json({ task, ...result }, result.status === 'failed' ? 500 : 200);
});
