// SCH-03 model comparison: runs compare/samples.json through several Workers AI models.
// Env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID. Output: compare/out/results.json + report.md
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CHECK_SCHEMA as SCHEMA, systemPrompt, userPrompt } from '../src/prompt-check.ts';

const LV = { 'unter A2': 'below-a2', A2: 'a2', B1: 'b1' };
const BACK = { 'below-a2': 'unter A2', a2: 'A2', b1: 'B1' };
const overallLevel = (c) => {
  const ls = Object.values(c).map((x) => LV[x.level] ?? 'below-a2');
  const b1 = ls.filter((l) => l === 'b1').length;
  const ok = ls.filter((l) => l !== 'below-a2').length;
  return BACK[b1 >= 3 ? 'b1' : ok >= 3 ? 'a2' : 'below-a2'];
};

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) throw new Error('missing Cloudflare env');
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/ai`;
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

// neurons per 1M tokens [in, out] — Workers AI pricing page, Dec 2026
const MODELS = {
  '@cf/google/gemma-4-26b-a4b-it': [9091, 27273],
  '@cf/openai/gpt-oss-120b': [31818, 68182],
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [31876, 50488],
  '@cf/zai-org/glm-4.7-flash': [5500, 36400],
  '@cf/qwen/qwen3.8-27b': [0, 0], // rate unknown: neurons column not valid for this row
};
const ONLY = process.env.MODELS ? process.env.MODELS.split(',') : null;
for (const m of Object.keys(MODELS)) if (ONLY && !ONLY.includes(m)) delete MODELS[m];
const LANGS = ['ru', 'ar']; // explanation language rotates over letters

const samples = JSON.parse(readFileSync(new URL('./samples.json', import.meta.url)));
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });

async function listModels() {
  const r = await fetch(`${base}/models/search?task=Text%20Generation&per_page=100`, { headers: H, signal: AbortSignal.timeout(30000) });
  const j = await r.json();
  return (j.result ?? []).map((m) => m.name).sort();
}

function extractJson(s) {
  if (typeof s === 'object' && s) return s;
  const m = String(s).match(/\{[\s\S]*\}/);
  return JSON.parse(m ? m[0] : s);
}

async function run(model, task, text, lang) {
  const messages = [
    { role: 'system', content: systemPrompt(lang) },
    { role: 'user', content: userPrompt(task, text) },
  ];
  const body = { messages, max_tokens: 1800, temperature: 0.2, response_format: { type: 'json_schema', json_schema: SCHEMA } };
  const t0 = Date.now();
  let r = await fetch(`${base}/run/${model}`, { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }).catch((e) => ({ json: async () => ({ success: false, errors: [String(e)] }) }));
  let j = await r.json();
  const first = j.success ? null : JSON.stringify(j.errors ?? j).slice(0, 300);
  if (!j.success) {
    // some models (gpt-oss) take Responses-style input
    r = await fetch(`${base}/run/${model}`, {
      method: 'POST', headers: H,
      body: JSON.stringify({ instructions: messages[0].content, input: messages[1].content, reasoning: { effort: 'low' } }),
      signal: AbortSignal.timeout(90000),
    }).catch((e) => ({ json: async () => ({ success: false, errors: [String(e)] }) }));
    j = await r.json();
  }
  const ms = Date.now() - t0;
  if (!j.success) return { error: `first: ${first} | fallback: ${JSON.stringify(j.errors ?? j).slice(0, 300)}`, ms };
  const res = j.result;
  const msg = res.choices?.[0]?.message;
  let raw = res.response ?? res.output_text ?? msg?.content ?? msg?.reasoning_content;
  if (!raw && Array.isArray(res.output)) raw = res.output.flatMap((o) => o.content ?? []).map((c) => c.text ?? '').join('');
  const usage = res.usage ?? {};
  const [pin, pout] = MODELS[model];
  const neurons = ((usage.prompt_tokens ?? usage.input_tokens ?? 0) * pin + (usage.completion_tokens ?? usage.output_tokens ?? 0) * pout) / 1e6;
  try {
    const parsed = extractJson(raw);
    return { parsed, overall: overallLevel(parsed.criteria), usage, neurons: Math.round(neurons), ms };
  } catch (e) {
    return { error: `bad JSON: ${String(raw).slice(0, 200)} | keys: ${Object.keys(res).join(',')} | ${JSON.stringify(res).slice(0, 400)}`, usage, neurons: Math.round(neurons), ms };
  }
}

const available = await listModels();
const results = { available, runs: {} };
for (const model of Object.keys(MODELS)) {
  results.runs[model] = [];
  for (const [i, l] of samples.letters.entries()) {
    const lang = LANGS[i % LANGS.length];
    const out = await run(model, samples.tasks[l.task], l.text, lang);
    results.runs[model].push({ id: l.id, expected: l.expected, lang, ...out });
    console.log(model, l.id, out.overall ?? out.error, out.neurons, `${out.ms}ms`);
  }
}
writeFileSync(new URL('./out/results.json', import.meta.url), JSON.stringify(results, null, 2));

const rank = { 'unter A2': 0, A2: 1, B1: 2 };
let md = '# SCH-03: сравнение моделей Workers AI\n\n| Модель | Совпало | ±1 уровень | Ошибок JSON | Нейронов на проверку (сред.) | Проверок в день из 10 000 | Время, с (сред.) |\n|---|---|---|---|---|---|---|\n';
for (const [model, runs] of Object.entries(results.runs)) {
  const ok = runs.filter((r) => r.overall);
  const exact = ok.filter((r) => r.overall === r.expected).length;
  const near = ok.filter((r) => Math.abs(rank[r.overall] - rank[r.expected]) <= 1).length;
  const avgN = ok.length ? ok.reduce((s, r) => s + r.neurons, 0) / ok.length : 0;
  const avgT = runs.reduce((s, r) => s + r.ms, 0) / runs.length / 1000;
  md += `| ${model} | ${exact}/10 | ${near}/10 | ${runs.length - ok.length} | ${avgN.toFixed(0)} | ${avgN ? Math.floor(10000 / avgN) : '—'} | ${avgT.toFixed(1)} |\n`;
}
md += '\n## По письмам\n\n| Письмо | Ожидание |' + Object.keys(results.runs).map((m) => ` ${m.split('/').pop()} |`).join('') + '\n|---|---|' + Object.keys(results.runs).map(() => '---|').join('') + '\n';
for (const [i, l] of samples.letters.entries()) {
  md += `| ${l.id} | ${l.expected} |` + Object.values(results.runs).map((runs) => ` ${runs[i].overall ?? 'ошибка'} |`).join('') + '\n';
}
writeFileSync(new URL('./out/report.md', import.meta.url), md);
console.log(md);
