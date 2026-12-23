import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { HINTS } from '../src/api.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
function env() { return { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' }; }
async function signIn(e, login) {
  const r = await worker.fetch(new Request(`${O}/auth/dev?login=${login}`), e);
  return r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder=')).split(';')[0];
}
const req = (e, c, path, method = 'GET', body, origin = O) => worker.fetch(new Request(O + path, { method, headers: { cookie: c, origin, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);

// Every error body keeps 'error' and adds 'code' (the same snake_case value) and a one-sentence 'hint'.
function expectAgentError(body, code) {
  expect(body.error).toBe(code);
  expect(body.code).toBe(code);
  expect(body.code).toMatch(/^[a-z]+(_[a-z]+)*$/);
  expect(typeof body.hint).toBe('string');
  expect(body.hint.split(/[.!?]\s/).length).toBe(1);
  expect(body.hint).toMatch(/[.!?]$/);
}

describe('error bodies', () => {
  test('refusals keep error and add code and hint', async () => {
    const e = env(), a = await signIn(e, 'alice');
    const bad = await req(e, a, '/api/businesses', 'POST', { name: 'acme' }, 'http://evil.example');
    expect(bad.status).toBe(403);
    expectAgentError(await bad.json(), 'bad_origin');

    const notJson = await worker.fetch(new Request(O + '/api/businesses', { method: 'POST', headers: { cookie: a, origin: O, 'content-type': 'text/plain' }, body: 'x' }), e);
    expect(notJson.status).toBe(415);
    expectAgentError(await notJson.json(), 'json_only');

    const name = await req(e, a, '/api/businesses', 'POST', { name: 'login' });
    expect(name.status).toBe(400);
    expectAgentError(await name.json(), 'name_reserved');

    const missing = await req(e, a, '/api/businesses/nope', 'GET');
    expect(missing.status).toBe(404);
    expectAgentError(await missing.json(), 'not_found');
  });

  test('signed-out API call answers sign_in with code and hint', async () => {
    const r = await worker.fetch(new Request(O + '/api/me'), env());
    expect(r.status).toBe(401);
    expectAgentError(await r.json(), 'sign_in');
  });

  test('every error code the API can send has a hint', () => {
    const sources = ['../src/api.js', '../src/lifecycle.js', '../src/site.js', '../src/policy.js', '../src/index.js'];
    const codes = new Set();
    for (const f of sources) {
      const text = readFileSync(new URL(f, import.meta.url), 'utf8');
      for (const m of text.matchAll(/(?:err\(\d+, |refuse\(\d+, |apiError\(\d+, |http: \d+, error: |error: )'([a-z_]+)'/g)) codes.add(m[1]);
    }
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) expect(HINTS[c], `no hint for ${c}`).toBeTruthy();
  });
});

test('a declined idea has its own hint and is documented as 422', async () => {
  const { HINTS } = await import('../src/api.js');
  const { OPENAPI } = await import('../src/openapi.js');
  expect(HINTS.declined).toMatch(/legal and honest/);
  expect(Object.keys(OPENAPI.paths['/api/onboard'].post.responses)).toContain('422');
});
