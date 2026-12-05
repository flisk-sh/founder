import { expect, test } from 'bun:test';
import { approve } from '../src/lifecycle.js';
import { PUBLISH_TASK, workHash } from '../src/policy.js';
import { d1 } from './d1.js';

test.each([
  [{ ...PUBLISH_TASK, kind: 'engineering', title: 'Publish the summer menu' }, 'failed', false],
  [{ ...PUBLISH_TASK, title: 'Make the draft available' }, 'done', true],
])('only the explicit publish kind can put a draft online ($kind)', async (task, status, published) => {
  const env = { DB: d1() };
  const me = { id: 'u1' };
  const now = Date.now();
  await env.DB.prepare('INSERT INTO businesses (id, user_id, name, status, created) VALUES (?, ?, ?, ?, ?)')
    .bind('b1', me.id, 'bakery', 'active', now).run();
  await env.DB.prepare('INSERT INTO drafts (business_id, data, updated) VALUES (?, ?, ?)')
    .bind('b1', '{}', now).run();
  const work = { ...task, id: 'w1', business_id: 'b1', status: 'proposed', b_status: 'active' };
  work.hash = await workHash(work);
  await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(work.id, work.business_id, work.kind, work.title, work.body, work.spend_kind, work.cost_usd, work.status, work.hash, now).run();

  expect(await approve(env, me, work, work.hash, now)).toEqual({ status });
  const site = await env.DB.prepare('SELECT published FROM sites WHERE business_id = ?').bind('b1').first();
  expect(Boolean(site)).toBe(published);
});
