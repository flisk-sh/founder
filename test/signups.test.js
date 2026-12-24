import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
function env() { return { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' }; }

async function signIn(e, login) {
  const r = await worker.fetch(new Request(`${O}/auth/dev?login=${login}`), e);
  return r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder=')).split(';')[0];
}

const req = (e, c, path, method = 'GET', body, origin = O) => worker.fetch(
  new Request(O + path, {
    method,
    headers: { cookie: c, origin, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }),
  e,
);

describe('signups', () => {
  test('sign-up counts use the true total, not the page window', async () => {
    const e = env();
    const a = await signIn(e, 'alice');
    const created = await req(e, a, '/api/businesses', 'POST', { name: 'acme', one_liner: 'x', north_star: 'Paying customers' });
    const { id } = await created.json();

    for (let i = 0; i < 205; i++) {
      await e.DB.prepare('INSERT INTO signups (business_id, email, at) VALUES (?, ?, ?)').bind(id, `u${i}@x.com`, i + 1).run();
    }

    const res = await req(e, a, `/api/businesses/${id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.site.signups_total).toBe(205);
    expect(body.site.signups.length).toBeLessThanOrEqual(200);
    expect(body.site.signups.length).toBe(200);
  });
});
