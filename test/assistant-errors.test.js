import { expect, spyOn, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const origin = 'http://localhost';
const fixtureKey = 'synthetic-fixture-key';
const privateDetail = 'synthetic-private-provider-detail';
const denied = () => new Response(privateDetail, { status: 401 });
const forbidden = () => new Response(privateDetail, { status: 403 });
const busy = () => new Response(privateDetail, { status: 503 });
const brokenNetwork = () => { throw Object.assign(new Error(privateDetail), { name: privateDetail }); };
const timedOut = () => { throw new DOMException(privateDetail, 'TimeoutError'); };
const cases = [
  ['401', denied, 'the AI key was not accepted'],
  ['403', forbidden, 'the AI key was not accepted'],
  ['503', busy, 'Try again in a few minutes'],
  ['network error', brokenNetwork, 'Try again in a few minutes'],
  ['timeout', timedOut, 'Try again in a few minutes'],
];

test.each(cases)('a failed cabinet job reports %s without exposing provider details or spending', async (_case, fetch, expected) => {
  const env = { DB: d1(), SESSION_SECRET: 'test-session', DEV_LOGIN: '1' };
  const session = await worker.fetch(new Request(origin + '/auth/dev?login=alice'), env);
  const cookie = session.headers.getSetCookie().find((value) => value.startsWith('flisk_founder=')).split(';')[0];
  const request = (path, body) => worker.fetch(new Request(origin + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie, origin, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);

  const { id } = await (await request('/api/onboard', { idea: 'dog walking in Utrecht' })).json();
  await request(`/api/businesses/${id}/start`, {});
  const { work } = await (await request(`/api/businesses/${id}`)).json();
  const job = work.find((w) => w.kind === 'research');
  env.INFERENCE = { fetch };
  env.INFERENCE_KEY = fixtureKey;
  const warn = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    // Approving only queues the job; the page then pulls it through /run, so the failure shows on the run.
    const queued = await (await request(`/api/work/${job.id}/approve`, { hash: job.hash })).json();
    expect(queued.status).toBe('approved');
    const approved = await (await request(`/api/work/${job.id}/run`, {})).json();
    expect(approved.status).toBe('failed');
    const board = await (await request(`/api/businesses/${id}`)).json();
    const failed = board.work.find((w) => w.id === job.id);
    expect(failed.verified).toContain(expected);
    if (expected === 'the AI key was not accepted') {
      expect(failed.verified).toContain('server owner');
      expect(failed.verified).not.toContain('Try again in a few minutes');
    }
    expect(failed.verified).toContain('Nothing was spent');
    expect(board.spent.llm).toBe(0);
    const recorded = JSON.stringify({ approved, failed, audit: board.audit, warnings: warn.mock.calls });
    expect(recorded).not.toContain(fixtureKey);
    expect(recorded).not.toContain(privateDetail);
  } finally {
    warn.mockRestore();
    env.DB.raw.close();
  }
});
