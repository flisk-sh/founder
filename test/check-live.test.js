import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { check, problems } from '../scripts/check-live.mjs';

const BASE = 'https://founder.flisk.si';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', LOGIN_PUBLIC_KEY: '' });
// The real Worker answers, so the check can never ask for something the site does not do.
const live = (e) => (req) => worker.fetch(req, e);
const quiet = { waitMs: 0, log: () => {} };

describe('live check used by the deploy workflow', () => {
  test('the Worker as it is passes', async () => {
    expect(await problems(BASE, live(env()))).toEqual([]);
    expect(await check(BASE, { fetchImpl: live(env()), ...quiet })).toBe('ok');
  });

  test('a broken database is reported as broken', async () => {
    const e = env();
    e.DB.raw.exec('DROP TABLE businesses');
    const found = await problems(BASE, live(e));
    expect(found.join('\n')).toContain('/s/no-such-page-check: 500');
    expect(await check(BASE, { fetchImpl: live(e), attempts: 2, ...quiet })).toBe('broken');
  });

  test('a missing page script or a site that does not answer is broken', async () => {
    const ok = live(env());
    const noScript = (req) => (new URL(req.url).pathname.startsWith('/_home/') ? new Response('gone', { status: 404 }) : ok(req));
    expect((await problems(BASE, noScript)).join('\n')).toContain('/_home/');
    expect(await check(BASE, { fetchImpl: () => Promise.reject(new Error('refused')), attempts: 1, ...quiet })).toBe('broken');
  });

  test('a bot challenge or a rate limit is "could not tell", which never rolls anything back', async () => {
    const challenge = async () => new Response('prove you are human', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
    expect(await check(BASE, { fetchImpl: challenge, ...quiet })).toBe('unknown');
    expect(await check(BASE, { fetchImpl: async () => new Response('slow down', { status: 429 }), ...quiet })).toBe('unknown');
  });

  test('one bad answer while a new version spreads is retried, not rolled back', async () => {
    const ok = live(env());
    let first = true;
    const flaky = (req) => {
      if (first) { first = false; return new Response('', { status: 503 }); }
      return ok(req);
    };
    expect(await check(BASE, { fetchImpl: flaky, ...quiet })).toBe('ok');
  });

  test('the deploy workflow rolls back only when the site worked before and is broken after', async () => {
    const yml = await Bun.file(new URL('../.github/workflows/deploy.yml', import.meta.url)).text();
    expect(yml).toContain("steps.after.outputs.result == 'broken' && steps.before.outputs.result == 'ok' && steps.live.outputs.id != ''");
    expect(yml.indexOf('id: before')).toBeLessThan(yml.indexOf('id: deploy'));
    expect(yml.indexOf('id: live')).toBeLessThan(yml.indexOf('id: deploy'));
    expect(yml).toContain('wrangler@4 rollback "$PREVIOUS"');
  });
});
