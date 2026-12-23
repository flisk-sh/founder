import { describe, expect, test } from 'bun:test';
import { d1 } from './d1.js';
import { approve, reject, runApproved, runNext, start, stop } from '../src/lifecycle.js';
import { fitsCap, PUBLISH_KIND, PUBLISH_KIND_SINCE, PUBLISH_TASK, workHash } from '../src/policy.js';
import { caps, spent } from '../src/store.js';

async function world(north_star = 'Customers') {
  const env = { DB: d1() }, me = { id: 'u1' }, now = Date.now();
  await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind('b1', 'u1', 'acme', 'x', north_star, 'paused', now).run();
  const w = { id: 'w1', business_id: 'b1', kind: 'research', title: 'Look around', body: '', spend_kind: 'llm', cost_usd: 0.2 };
  w.hash = await workHash(w);
  await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(w.id, 'b1', w.kind, w.title, '', w.spend_kind, w.cost_usd, 'proposed', w.hash, now).run();
  return { env, me, now, b: { id: 'b1', north_star }, w: { ...w, status: 'proposed', b_status: 'paused' } };
}
const status = async (env) => (await env.DB.prepare('SELECT status FROM work_items WHERE id = ?').bind('w1').first()).status;

describe('lifecycle', () => {
  test('start needs a north star', async () => {
    const { env, me, now, b } = await world('');
    expect((await start(env, me, b, now)).error).toBe('north_star_missing');
  });
  test('approve while paused queues the job; start queues it and runNext runs it', async () => {
    const { env, me, now, b, w } = await world();
    expect((await approve(env, me, w, w.hash, now)).status).toBe('approved');
    expect(await status(env)).toBe('approved');
    // Start answers at once: it never runs a job inside the request.
    const s = await start(env, me, b, now);
    expect(s.queued).toBe(1);
    expect(s.ran).toBe(0);
    expect(s.note).toContain('the 1 job');
    expect(await status(env)).toBe('approved');
    expect((await runNext(env, me, { id: 'b1', status: 'active' }, now)).ran).toBe(1);
    expect(['done', 'failed']).toContain(await status(env));
    expect((await runNext(env, me, { id: 'b1', status: 'active' }, now)).status).toBe('idle');
  });
  test('runNext refuses a business that is not started', async () => {
    const { env, me, now, w } = await world();
    await approve(env, me, w, w.hash, now);
    expect((await runNext(env, me, { id: 'b1', status: 'paused' }, now)).error).toBe('not_started');
    expect(await status(env)).toBe('approved');
  });
  test('an approved job can be taken back, and its reservation released once', async () => {
    const { env, me, now, w } = await world();
    await approve(env, me, w, w.hash, now);
    expect((await spent(env, 'b1', now)).llm).toBe(0.2);
    const out = await reject(env, me, { ...w, status: 'approved' }, now);
    expect(out.status).toBe('rejected');
    expect((await spent(env, 'b1', now)).llm).toBe(0);
    expect((await reject(env, me, { ...w, status: 'rejected' }, now)).error).toBe('already_decided');
  });
  test('stop cancels a running job; when it finishes it stays cancelled and releases once', async () => {
    const { env, me, now, b, w } = await world();
    await approve(env, me, w, w.hash, now);
    await start(env, me, b, now);
    // A job claimed by run-next is 'running' while the model call is out.
    await env.DB.prepare("UPDATE work_items SET status = 'running', decided = ? WHERE id = ?").bind(now, w.id).run();
    await stop(env, me, b, now);
    expect(await status(env)).toBe('cancelled');
    // Finishing it now must not flip it to done or release the reservation a second time.
    const out = await runApproved(env, me, w.id, now);
    expect(out.status).toBe('already_running_or_done');
    expect(await status(env)).toBe('cancelled');
    const rows = (await env.DB.prepare("SELECT note FROM meter WHERE note LIKE 'released%'").all()).results;
    expect(rows).toEqual([{ note: 'released: stop' }]);
  });
  test('stop cancels queued work and leaves proposed work untouched while refusing approvals', async () => {
    const { env, me, now, b, w } = await world();
    await approve(env, me, w, w.hash, now);
    await stop(env, me, b, now);
    expect(await status(env)).toBe('cancelled');
    await env.DB.prepare("UPDATE work_items SET status = 'proposed', decided = NULL WHERE id = ?").bind(w.id).run();
    await stop(env, me, b, now);
    expect(await status(env)).toBe('proposed');
    expect((await approve(env, me, { ...w, status: 'proposed', b_status: 'stopped' }, w.hash, now)).error).toBe('business_stopped');
  });
  test('stop releases the money reserved for approved jobs, once', async () => {
    const { env, me, now, b, w } = await world();
    const before = await spent(env, 'b1', now);
    await approve(env, me, w, w.hash, now);
    expect((await spent(env, 'b1', now)).llm).toBe(0.2);

    await stop(env, me, b, now);
    await stop(env, me, b, now); // a second STOP must not release again

    const after = await spent(env, 'b1', now);
    expect(after).toEqual(before);
    const limit = await caps(env, 'b1');
    expect(fitsCap('llm', limit.llm, after, limit).ok).toBe(true); // the whole cap is free
    const { results } = await env.DB.prepare('SELECT cost_usd, note FROM meter ORDER BY rowid').all();
    expect(results).toEqual([
      { cost_usd: 0.2, note: 'reserved: Look around' },
      { cost_usd: -0.2, note: 'released: stop' },
    ]);
  });

  test('two concurrent approvals of the same job reserve cost only once (#126)', async () => {
    const { env, me, now, b, w } = await world();
    const [a, c] = await Promise.all([
      approve(env, me, w, w.hash, now),
      approve(env, me, w, w.hash, now),
    ]);
    expect([a, c].filter((r) => r.status === 'approved')).toHaveLength(1);
    expect([a, c].filter((r) => r.error === 'already_decided')).toHaveLength(1);
    expect((await spent(env, 'b1', now)).llm).toBe(0.2);
  });

  test('stop leaves proposed jobs and real cost rows untouched', async () => {
    const { env, me, now, b } = await world();
    await env.DB.prepare('INSERT INTO meter (business_id, kind, cost_usd, note, at) VALUES (?, ?, ?, ?, ?)')
      .bind('b1', 'llm', 1.5, 'real cost of an earlier job', now).run();

    await stop(env, me, b, now);

    expect((await spent(env, 'b1', now)).llm).toBe(1.5);
    expect((await env.DB.prepare('SELECT COUNT(*) AS c FROM meter').first()).c).toBe(1);
  });

  test('stop in a later month does not give that month extra budget', async () => {
    const { env, me, b, w } = await world();
    const january = Date.UTC(2026, 0, 31), february = Date.UTC(2026, 1, 1);

    await approve(env, me, w, w.hash, january);
    await stop(env, me, b, february);

    expect((await spent(env, 'b1', february)).llm).toBe(0);
    expect((await env.DB.prepare('SELECT SUM(cost_usd) AS s FROM meter').first()).s).toBe(0);
});
  test('a changed job cannot be approved with the old hash; a decided job cannot be rejected', async () => {
    const { env, me, now, w } = await world();
    expect((await approve(env, me, w, 'stale', now)).error).toBe('approval_mismatch');
    expect((await reject(env, me, w, now)).status).toBe('rejected');
    expect((await reject(env, me, { ...w, status: 'rejected' }, now)).error).toBe('already_decided');
  });
});

test('start with nothing queued says so', async () => {
  const { d1: mk } = await import('./d1.js');
  const env = { DB: mk() }, now = Date.now();
  await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind('b2', 'u1', 'beta', 'x', 'Customers', 'paused', now).run();
  const s = await start(env, { id: 'u1' }, { id: 'b2', north_star: 'Customers' }, now);
  expect(s.ran).toBe(0);
  expect(s.note).toContain('Nothing is waiting');
});

describe('only an explicit publish job puts the page online', () => {
  // A business with a web page draft and one approved job of the given kind and title.
  async function approvedJob(kind, title) {
    const env = { DB: d1() }, me = { id: 'u1' }, now = Date.now();
    await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind('b1', 'u1', 'acme', 'x', 'Customers', 'active', now).run();
    await env.DB.prepare('INSERT INTO drafts (business_id, data, offline, updated) VALUES (?, ?, 1, ?)').bind('b1', JSON.stringify({ brand: 'Acme', headline: 'Hello' }), now).run();
    const w = { id: 'w1', business_id: 'b1', kind, title, body: '', spend_kind: 'infra', cost_usd: 1 };
    w.hash = await workHash(w);
    await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(w.id, 'b1', kind, title, '', 'infra', 1, 'approved', w.hash, now).run();
    return { env, me, now };
  }
  const sites = async (env) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM sites').first()).n;

  test('a job titled "Publish the summer menu" that is not the publish kind creates no site', async () => {
    const { env, me, now } = await approvedJob('engineering', 'Publish the summer menu');
    const out = await runApproved(env, me, 'w1', now);
    expect(out.status).not.toBe('done');
    expect(await sites(env)).toBe(0);
  });
  test('the explicit publish job still puts the page online', async () => {
    const { env, me, now } = await approvedJob(PUBLISH_KIND, 'Put your web page online');
    expect((await runApproved(env, me, 'w1', now)).status).toBe('done');
    expect(await sites(env)).toBe(1);
  });
  // A stored stock job from before the publish kind: still proposed, so the owner approves the hash it was stored with.
  async function storedStockJob(created) {
    const env = { DB: d1() }, me = { id: 'u1' }, now = Date.now();
    await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind('b1', 'u1', 'acme', 'x', 'Customers', 'active', now).run();
    await env.DB.prepare('INSERT INTO drafts (business_id, data, offline, updated) VALUES (?, ?, 1, ?)').bind('b1', JSON.stringify({ brand: 'Acme', headline: 'Hello' }), now).run();
    const w = { ...PUBLISH_TASK, id: 'w1', business_id: 'b1', kind: 'engineering' };
    w.hash = await workHash(w);
    await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(w.id, 'b1', w.kind, w.title, w.body, w.spend_kind, w.cost_usd, 'proposed', w.hash, created).run();
    expect((await approve(env, me, { ...w, status: 'proposed', b_status: 'active' }, w.hash, now)).status).toBe('approved');
    await runApproved(env, me, 'w1', now);
    return env;
  }
  test('a stock job stored as engineering before the publish kind can be approved and goes online (#104)', async () => {
    expect(await sites(await storedStockJob(PUBLISH_KIND_SINCE - 1))).toBe(1);
  });
  test('the same text as an engineering job made later publishes nothing', async () => {
    expect(await sites(await storedStockJob(PUBLISH_KIND_SINCE))).toBe(0);
  });
});

