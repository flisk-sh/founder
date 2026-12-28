// The nightly step (a Worker cron trigger). For every business that is started and has nothing waiting for an answer, it writes ONE new
// proposed job, provided a north star is still set. It never approves, runs or spends anything: the owner still says yes to every job and every dollar.
import { nextJob } from './brain.js';
import { workHash } from './policy.js';
import { audit } from './store.js';

export async function nightly(env, now = Date.now()) {
  const { results } = await env.DB.prepare("SELECT b.* FROM businesses b WHERE b.status = 'active' AND trim(b.north_star) <> '' AND NOT EXISTS (SELECT 1 FROM work_items w WHERE w.business_id = b.id AND w.status = 'proposed') LIMIT 200").all();
  let made = 0;
  for (const b of results || []) {
    const titles = (await env.DB.prepare('SELECT title FROM work_items WHERE business_id = ? ORDER BY created DESC LIMIT 40').bind(b.id).all()).results.map((r) => r.title);
    const t = await nextJob(env, b, titles).catch(() => null);
    if (!t) continue;
    const w = { id: crypto.randomUUID(), business_id: b.id, ...t };
    w.hash = await workHash(w);
    await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(w.id, b.id, w.kind, w.title, w.body, w.spend_kind, w.cost_usd, 'proposed', w.hash, now, 'night').run();
    await audit(env, b.id, b.user_id, 'proposed', `${w.title} (overnight idea, up to $${w.cost_usd})`, now);
    made++;
  }
  return { checked: (results || []).length, made };
}
