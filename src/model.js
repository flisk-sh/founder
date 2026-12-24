// One way to ask a model: inference.flisk.si only (INFERENCE service binding, else fetch with INFERENCE_KEY).
// Return text on success or a fixed failure reason without copying upstream details.
export const FLISK_MODEL = 'flisk-wolf-chat';

export async function ask(env, messages, { maxTokens = 900, temperature = 0.6 } = {}) {
  if (!env.INFERENCE_KEY) return { ok: false, reason: 'missing-key' };
  const call = env.INFERENCE ? (u, o) => env.INFERENCE.fetch(u, o) : fetch;
  try {
    const res = await call('https://inference.flisk.si/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.INFERENCE_KEY}` },
      body: JSON.stringify({ model: FLISK_MODEL, messages, max_tokens: maxTokens, temperature }), signal: AbortSignal.timeout(85000),
    });
    if (res.ok) {
      const j = await res.json();
      const text = j?.choices?.[0]?.message?.content;
      if (text) return { ok: true, text, model: FLISK_MODEL };
      console.warn('inference: ok but no text');
    } else {
      console.warn('inference failed: HTTP', res.status);
      if (res.status === 401 || res.status === 403) return { ok: false, reason: 'key-rejected' };
    }
  } catch { console.warn('inference request failed'); }
  return { ok: false, reason: 'unavailable' };
}

// The first JSON object in a model answer. Small models add prose, code fences, trailing commas and raw newlines.
export function firstJson(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  const raw = s.slice(a, b + 1);
  for (const t of [raw, raw.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u001f]+/g, ' ')]) { try { return JSON.parse(t); } catch { /* next */ } }
  return null;
}
