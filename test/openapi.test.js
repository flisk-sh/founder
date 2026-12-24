import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { OPENAPI } from '../src/openapi.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
function env() { return { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' }; }
async function signIn(e, login) {
  const r = await worker.fetch(new Request(`${O}/auth/dev?login=${login}`), e);
  return r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder=')).split(';')[0];
}
const req = (e, c, path, method = 'GET', body, origin = O) => worker.fetch(new Request(O + path, { method, headers: { cookie: c, origin, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);

// One owner with a business and one proposed job, so every documented {id} is a real one.
async function setup() {
  const e = env(), a = await signIn(e, 'alice');
  const biz = await (await req(e, a, '/api/businesses', 'POST', { name: 'acme', one_liner: 'x', north_star: 'Paying customers' })).json();
  const work = await (await req(e, a, `/api/businesses/${biz.id}/work`, 'POST', { kind: 'research', title: 'Find buyers', body: 'List five buyers.', cost_usd: 0 })).json();
  return { e, a, id: biz.id, work: work.id };
}

describe('openapi.json', () => {
  test('is served as an OpenAPI 3.1 document to anyone', async () => {
    const r = await worker.fetch(new Request(O + '/openapi.json'), env());
    expect(r.status).toBe(200);
    const doc = await r.json();
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths['/api/me'].get).toBeTruthy();
    expect(doc.components.schemas.Error.required).toEqual(['error', 'code', 'hint']);
  });

  // A documented route that the router does not answer falls through to the 404 not_found; real ids make any such 404 a missing route.
  const ops = Object.entries(OPENAPI.paths).flatMap(([path, item]) => Object.keys(item).filter((k) => ['get', 'post', 'put', 'delete'].includes(k)).map((method) => [method, path]));
  test('documents every API operation', () => expect(ops.length).toBe(21));
  for (const [method, path] of ops) {
    test(`${method.toUpperCase()} ${path} exists in the router`, async () => {
      const { e, a, id, work } = await setup();
      const concrete = path.replace('{id}', path.startsWith('/api/work/') ? work : id);
      const M = method.toUpperCase();
      const r = await req(e, a, concrete, M, M === 'GET' ? undefined : {});
      expect(r.status === 404 && (await r.clone().json()).code === 'not_found').toBe(false);
    });
  }
});

describe('landing page', () => {
  test('head links the API description as service-desc', async () => {
    const html = await (await worker.fetch(new Request(O + '/'), env())).text();
    expect(html).toContain('<link rel="service-desc" type="application/openapi+json" href="/openapi.json">');
  });
});
