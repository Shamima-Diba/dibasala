import { assertEquals } from 'jsr:@std/assert@1';
import { classify, mcqProblem, normPrompt, parseModel, rankModels, wikipediaApiUrl } from './logic.ts';

Deno.test('parseModel accepts only stable flash / flash-lite names', () => {
  assertEquals(parseModel('models/gemini-3.5-flash-lite')?.tier, 'flash-lite');
  assertEquals(parseModel('models/gemini-2.5-flash')?.version, [2, 5]);
  for (const bad of ['models/gemini-3.5-flash-preview-09-2026', 'models/gemini-2.0-flash-exp', 'models/gemini-pro',
    'models/gemini-2.5-pro', 'models/gemini-flash-latest', 'models/gemini-2.0-flash-001', 'models/embedding-001']) {
    assertEquals(parseModel(bad), null, bad);
  }
});

Deno.test('rankModels prefers the tier, then the newest version (numeric, not lexical)', () => {
  const names = ['models/gemini-2.5-flash', 'models/gemini-3.5-flash-lite', 'models/gemini-2.5-flash-lite',
    'models/gemini-10.0-flash-lite', 'models/gemini-3.5-flash', 'models/gemini-3.5-flash-preview'];
  assertEquals(rankModels(names, 'flash-lite'), ['gemini-10.0-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash']);
  assertEquals(rankModels(names, 'flash')[0], 'gemini-3.5-flash');
  assertEquals(rankModels([], 'flash'), []);
});

Deno.test('classify only treats definite failures as dead', () => {
  assertEquals(classify(200), 'ok');
  assertEquals(classify(301), 'ok');
  assertEquals(classify(404), 'dead');
  assertEquals(classify(410), 'dead');
  for (const s of [401, 403, 429, 500, 502, 503]) assertEquals(classify(s), 'inconclusive', String(s));
  assertEquals(classify(null, new TypeError('dns error')), 'dead');
  assertEquals(classify(null, new DOMException('t', 'TimeoutError')), 'inconclusive');
  assertEquals(classify(null, new DOMException('a', 'AbortError')), 'inconclusive');
});

Deno.test('wikipediaApiUrl maps article URLs to the REST summary API', () => {
  assertEquals(wikipediaApiUrl("https://en.wikipedia.org/wiki/Newton's_laws_of_motion"),
    "https://en.wikipedia.org/api/rest_v1/page/summary/Newton's_laws_of_motion?redirect=true");
  assertEquals(wikipediaApiUrl('https://en.wikipedia.org/wiki/Ohm%27s_law#History'),
    "https://en.wikipedia.org/api/rest_v1/page/summary/Ohm's_law?redirect=true");
  assertEquals(wikipediaApiUrl('https://bn.wikipedia.org/wiki/%E0%A6%AA%E0%A6%A6%E0%A7%8D%E0%A6%AE%E0%A6%BE'),
    'https://bn.wikipedia.org/api/rest_v1/page/summary/%E0%A6%AA%E0%A6%A6%E0%A7%8D%E0%A6%AE%E0%A6%BE?redirect=true');
  assertEquals(wikipediaApiUrl('https://phet.colorado.edu/en/simulations/ph-scale'), null);
});

Deno.test('mcqProblem mirrors the SQL validator', () => {
  const ok = { prompt_bn: 'প্রশ্নটি কী?', options: ['a', 'b', 'c', 'd'], correct_index: 2, explanation_bn: 'কারণ এটি সঠিক।' };
  assertEquals(mcqProblem(ok), null);
  assertEquals(mcqProblem({ ...ok, options: ['a', 'A ', 'c', 'd'] }), 'duplicate option');
  assertEquals(mcqProblem({ ...ok, options: ['a', 'b', 'c'] }), 'options must be 4');
  assertEquals(mcqProblem({ ...ok, correct_index: 4 }), 'correct_index');
  assertEquals(mcqProblem({ ...ok, correct_index: 1.5 }), 'correct_index');
  assertEquals(mcqProblem({ ...ok, prompt_bn: 'abc' }), 'prompt_bn');
  assertEquals(mcqProblem({ ...ok, explanation_bn: '' }), 'explanation_bn');
  assertEquals(mcqProblem({ ...ok, options: ['a', 'b', 'c', 7] }), 'option type');
  assertEquals(mcqProblem(null), 'not an object');
});

Deno.test('normPrompt ignores spacing and punctuation for duplicate detection', () => {
  assertEquals(normPrompt('sin 30° এর মান কত?'), normPrompt('sin  30° এর মান কত'));
  assertEquals(normPrompt('A, B.'), 'a b');
});
