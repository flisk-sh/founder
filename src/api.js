// The cabinet API. Every query is scoped to the signed-in user; another user's business answers 404, never 403.
import { fromOurPages } from './auth.js';
import { chat, onboard } from './brain.js';
import { endExperiment, experimentStats, siteStats, startExperiment } from './site.js';
import { syncShortLink } from './shortlink.js';
import { approve, reject, retry, runNext, runNow, start, stop } from './lifecycle.js';
import { audit, caps, own, spent } from './store.js';
import { checkName, HOLD_MS, KINDS, SPEND, workHash } from './policy.js';

const id = () => crypto.randomUUID();
export const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
// Every error body carries the same 'error' value as before, plus a stable snake_case 'code' (the same value) and a one-sentence 'hint' for people and agents.
export const HINTS = {
  bad_origin: 'Send changes from the Founder page itself; requests from other sites are refused.',
  json_only: 'Send the request body as JSON with the content-type application/json.',
  not_found: 'Check the business or work id; it must belong to the signed-in account.',
  account_switched: 'This browser switched to another account; reload the page and send the request again.',
  sign_in: 'Sign in first, then send the request again.',
  server_error: 'Something went wrong on our side; try again in a moment.',
  too_long: 'Shorten the text to the stated limit and send it again.',
  declined: 'Founder only helps with a legal and honest business; describe a different idea.',
  idea_short: 'Describe the idea in at least 8 characters so a plan can be made.',
  limit_reached: 'An account can hold up to 3 businesses; delete one before making another.',
  name_taken: 'Pick a different business name, because this one is already in use.',
  name_held: 'This name was used by a recently deleted business and is held for a while; pick another.',
  name_invalid: 'Use 3 to 31 lowercase letters, digits or single hyphens, not starting or ending with a hyphen.',
  name_reserved: 'This name is reserved for Flisk; pick a different one.',
  empty: 'Send a non-empty text value.',
  cap_invalid: 'Set each cap to a number from 0 to 10000.',
  confirm_name: 'Send the business name again in the confirm field to delete it.',
  work_invalid: 'Send a kind, a title and a cost between 0 and 1000.',
  north_star_missing: 'Set a north star (one number to track) in settings before starting the business.',
  over_cap: 'This job would go over its monthly cap; raise the cap or wait for next month.',
  already_decided: 'This job already has a decision, so it cannot be changed again.',
  approval_mismatch: 'The job changed since you viewed it; reload it and approve again.',
  business_stopped: 'The business is stopped; start it before approving jobs.',
  not_failed: 'Only a failed job can be retried.',
  not_started: 'Start the business before running jobs.',
  page_not_online: 'Publish the web page before running an A/B test.',
  variant_empty: 'Give the test version at least one headline, sub line or button text.',
  no_test: 'There is no running A/B test to end.',
};
const FALLBACK_HINT = 'The request was refused; check the error code and try again.';
// An error body: the 'error' value is unchanged; 'code' repeats it in the stable machine-readable form.
export const apiError = (status, code, extra = {}) => json(status, { ...extra, error: code, code, hint: extra.hint ?? HINTS[code] ?? FALLBACK_HINT });
const err = (status, code) => apiError(status, code);
// A lifecycle result is either the body to send, or { http, error, ... } for a refusal.
const reply = ({ http, ...rest }) => (rest.error ? apiError(http, rest.error, rest) : json(200, rest));
const str = (v, max) => String(v ?? '').trim().slice(0, max);

// Up to three names like the wanted one that are free now, so that a taken name is never a dead end.
async function freeNames(env, wanted, now) {
  const free = [];
  for (const end of [2, 3, 4, 5, 6, 7, 8, 9]) {
    const n = checkName(`${wanted.slice(0, 28).replace(/-+$/, '')}-${end}`);
    if (n.error) continue;
    const used = await env.DB.prepare('SELECT 1 AS used FROM businesses WHERE name = ?1 UNION SELECT 1 FROM name_holds WHERE name = ?1 AND until > ?2').bind(n.name, now).first();
    if (!used) free.push(n.name);
    if (free.length === 3) break;
  }
  return free;
}
const nameRefused = async (env, code, wanted, now) => apiError(409, code, { suggestions: await freeNames(env, wanted, now) });

export async function api(req, env, url, me, now = Date.now()) {
  const p = url.pathname, m = req.method;
  // A change must come from this site's own page: blocks cross-site form posts even if a cookie rides along.
  if (m !== 'GET' && m !== 'HEAD') {
    if (!fromOurPages(req, env)) return err(403, 'bad_origin');
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return err(415, 'json_only');
  }
  const body = m === 'POST' || m === 'PUT' || m === 'DELETE' ? await req.json().catch(() => ({})) : {};

  if (p === '/api/me' && m === 'GET') {
    const list = (await env.DB.prepare('SELECT id, name, one_liner, status FROM businesses WHERE user_id = ? ORDER BY created').bind(me.id).all()).results;
    return json(200, { user: me, businesses: list });
  }
  if (p === '/api/onboard' && m === 'POST') {
    // Too long is refused, not cut: a plan made from a clipped idea would silently ignore the rest of it.
    if (String(body.idea ?? '').trim().length > 500) return err(400, 'too_long');
    const idea = str(body.idea, 500);
    if (idea.length < 8) return err(400, 'idea_short');
    const count = await env.DB.prepare('SELECT COUNT(*) AS c FROM businesses WHERE user_id = ?').bind(me.id).first();
    if (count.c >= 3) return err(400, 'limit_reached');
    const d = await onboard(env, idea);
    if (d.refused) return apiError(422, 'declined', d.reason ? { hint: d.reason, reason: d.reason } : {});
    let base = body.name ? checkName(body.name) : checkName(d.name);
    if (base.error && body.name) return err(400, base.error);
    if (body.name) {
      const taken = await env.DB.prepare('SELECT 1 FROM businesses WHERE name = ?').bind(base.name).first();
      const held = await env.DB.prepare('SELECT until FROM name_holds WHERE name = ?').bind(base.name).first();
      if (taken) return nameRefused(env, 'name_taken', base.name, now);
      if (held && held.until > now) return nameRefused(env, 'name_held', base.name, now);
    }
    if (base.error) base = { name: 'biz-' + crypto.randomUUID().slice(0, 6) };
    const bid = id();
    let name = '';
    for (const n of [base.name, ...[2, 3, 4, 5, 6, 7, 8, 9].map((i) => `${base.name.slice(0, 28)}-${i}`)]) {
      const hold = await env.DB.prepare('SELECT until FROM name_holds WHERE name = ?').bind(n).first();
      if (hold && hold.until > now) continue;
      try {
        await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, vision, idea, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(bid, me.id, n, d.one_liner, d.north_star, d.vision, idea, 'paused', now).run();
        name = n; break;
      } catch { /* taken: try the next */ }
    }
    if (!name) return err(409, 'name_taken');
    const stmts = [];
    for (const [i, t] of d.tasks.entries()) {
      const w = { id: id(), business_id: bid, ...t };
      w.hash = await workHash(w);
      stmts.push(env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(w.id, bid, w.kind, w.title, w.body, w.spend_kind, w.cost_usd, 'proposed', w.hash, now + i, 'founder'));
    }
    stmts.push(env.DB.prepare('INSERT INTO drafts (business_id, data, offline, updated) VALUES (?, ?, ?, ?)').bind(bid, JSON.stringify(d.landing), d.offline ? 1 : 0, now));
    stmts.push(env.DB.prepare('INSERT INTO messages (business_id, role, content, at) VALUES (?, ?, ?, ?)').bind(bid, 'assistant',
      `Hello! I made a first plan for ${name}: a short description, a simple web page and ${d.tasks.length} first jobs.${d.offline ? ' This is a ready-made starter plan.' : ''} Nothing happens until you say yes to a job and press Start. You can ask me anything here.`, now));
    await env.DB.batch(stmts);
    await audit(env, bid, me.id, 'created', `From "${idea.slice(0, 120)}". Nothing happens until you press Start.`, now);
    return json(201, { id: bid, name, offline: d.offline });
  }
  if (p === '/api/businesses' && m === 'POST') {
    const n = checkName(body.name); if (n.error) return err(400, n.error);
    const count = await env.DB.prepare('SELECT COUNT(*) AS c FROM businesses WHERE user_id = ?').bind(me.id).first();
    if (count.c >= 3) return err(400, 'limit_reached');
    const hold = await env.DB.prepare('SELECT until FROM name_holds WHERE name = ?').bind(n.name).first();
    if (hold && hold.until > now) return nameRefused(env, 'name_held', n.name, now);
    const bid = id();
    try {
      await env.DB.prepare('INSERT INTO businesses (id, user_id, name, one_liner, north_star, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(bid, me.id, n.name, str(body.one_liner, 160), str(body.north_star, 80), 'paused', now).run();
    } catch { return nameRefused(env, 'name_taken', n.name, now); }
    await audit(env, bid, me.id, 'created', `Made ${n.name}. Nothing happens until you press Start.`, now);
    return json(201, { id: bid, name: n.name });
  }

  let r = p.match(/^\/api\/businesses\/([\w-]+)(\/[a-z-]+)?$/);
  if (r) {
    const b = await own(env, me.id, r[1]); if (!b) return err(404, 'not_found');
    const sub = r[2] || '';
    if (!sub && m === 'GET') {
      // A job left 'running' by an interrupted request (refresh, deploy, crash) is failed after ten minutes,
      // so its reservation is released and it can be retried instead of sitting in "Working…" forever.
      const stale = now - 10 * 60 * 1000;
      await env.DB.batch([
        env.DB.prepare("INSERT INTO meter (business_id, kind, cost_usd, note, at) SELECT business_id, spend_kind, -cost_usd, 'released: interrupted', ? FROM work_items WHERE business_id = ? AND status = 'running' AND decided < ?").bind(now, b.id, stale),
        env.DB.prepare("UPDATE work_items SET status = 'failed', result = '', verified = 'It stopped before finishing. Press Try again.', finished = ? WHERE business_id = ? AND status = 'running' AND decided < ?").bind(now, b.id, stale),
      ]);
      const work = (await env.DB.prepare('SELECT * FROM work_items WHERE business_id = ? ORDER BY created DESC LIMIT 100').bind(b.id).all()).results;
      const log = (await env.DB.prepare('SELECT action, detail, at FROM audit WHERE business_id = ? ORDER BY at DESC LIMIT 100').bind(b.id).all()).results;
      const draft = await env.DB.prepare('SELECT data, offline FROM drafts WHERE business_id = ?').bind(b.id).first();
      const msgs = (await env.DB.prepare('SELECT role, content, at FROM messages WHERE business_id = ? ORDER BY at DESC LIMIT 60').bind(b.id).all()).results.reverse();
      const site = await siteStats(env, b.id, now);
      // The short link follows the page: this also sets it up for pages that went online before short links existed.
      site.short = site.published ? await syncShortLink(env, b.name, true) : 'off';
      // Real totals across all jobs (the list above is only the 100 newest). Revenue is not tracked yet, so it is null, never a fake 0.
      const jobs = await env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS done FROM work_items WHERE business_id = ?").bind(b.id).first();
      return json(200, { business: b, caps: await caps(env, b.id), spent: await spent(env, b.id, now), work, jobs: { total: jobs.total, done: jobs.done }, audit: log, revenue: null, site, experiment: await experimentStats(env, b.id),
        draft: draft ? { ...JSON.parse(draft.data), offline: Boolean(draft.offline) } : null, messages: msgs });
    }
    if (sub === '/chat' && m === 'POST') {
      if (String(body.text ?? '').trim().length > 1000) return err(400, 'too_long');
      const text = str(body.text, 1000); if (!text) return err(400, 'empty');
      const tasks = (await env.DB.prepare('SELECT title, status FROM work_items WHERE business_id = ? ORDER BY created DESC LIMIT 15').bind(b.id).all()).results;
      const hist = (await env.DB.prepare('SELECT role, content FROM messages WHERE business_id = ? ORDER BY at DESC LIMIT 10').bind(b.id).all()).results.reverse();
      const out = await chat(env, b, tasks, hist, text);
      const stmts = [env.DB.prepare('INSERT INTO messages (business_id, role, content, at) VALUES (?, ?, ?, ?)').bind(b.id, 'user', text, now),
        env.DB.prepare('INSERT INTO messages (business_id, role, content, at) VALUES (?, ?, ?, ?)').bind(b.id, 'assistant', out.reply, now + 1)];
      let proposed = null;
      if (out.propose) {
        proposed = { id: id(), business_id: b.id, ...out.propose }; proposed.hash = await workHash(proposed);
        stmts.push(env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(proposed.id, b.id, proposed.kind, proposed.title, proposed.body, proposed.spend_kind, proposed.cost_usd, 'proposed', proposed.hash, now + 2, 'chat'));
      }
      await env.DB.batch(stmts);
      if (proposed) await audit(env, b.id, me.id, 'proposed', `${proposed.title} (from chat, up to $${proposed.cost_usd})`, now);
      return json(200, { reply: out.reply, proposed, offline: out.offline });
    }
    if ((sub === '/stop' || sub === '/start') && m === 'POST') {
      const out = await (sub === '/stop' ? stop : start)(env, me, b, now);
      return reply(out);
    }
    if (sub === '/run-next' && m === 'POST') return reply(await runNext(env, me, b, now));
    if (sub === '/caps' && m === 'PUT') {
      const stmts = [];
      for (const k of SPEND) if (body[k] !== undefined) {
        const v = Number(body[k]); if (!(v >= 0 && v <= 10000)) return err(400, 'cap_invalid');
        stmts.push(env.DB.prepare('INSERT INTO caps (business_id, kind, monthly_usd) VALUES (?, ?, ?) ON CONFLICT(business_id, kind) DO UPDATE SET monthly_usd = excluded.monthly_usd').bind(b.id, k, v));
      }
      if (stmts.length) await env.DB.batch(stmts);
      await audit(env, b.id, me.id, 'caps', SPEND.filter((k) => body[k] !== undefined).map((k) => `${k} $${Number(body[k])}`).join(', '), now);
      return json(200, { caps: await caps(env, b.id) });
    }
    if (sub === '/settings' && m === 'PUT') {
      await env.DB.prepare('UPDATE businesses SET one_liner = ?, north_star = ? WHERE id = ?').bind(str(body.one_liner, 160), str(body.north_star, 80), b.id).run();
      await audit(env, b.id, me.id, 'settings', `North star: ${str(body.north_star, 80) || '(none)'}`, now);
      return json(200, { ok: true });
    }
    if (sub === '/work' && m === 'POST') {
      const kind = KINDS.includes(body.kind) ? body.kind : null, spend = SPEND.includes(body.spend_kind) ? body.spend_kind : 'llm';
      const cost = Number(body.cost_usd ?? 0), title = str(body.title, 120);
      if (!kind || !title || !(cost >= 0 && cost <= 1000)) return err(400, 'work_invalid');
      const w = { id: id(), business_id: b.id, kind, title, body: str(body.body, 4000), spend_kind: spend, cost_usd: cost };
      w.hash = await workHash(w);
      await env.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(w.id, b.id, kind, title, w.body, spend, cost, 'proposed', w.hash, now).run();
      await audit(env, b.id, me.id, 'proposed', `${title} (${kind}, up to $${cost} ${spend})`, now);
      return json(201, w);
    }
    if (sub === '/unpublish' && m === 'POST') {
      const wasRunning = await env.DB.prepare('SELECT 1 FROM experiments WHERE business_id = ? AND running = 1').bind(b.id).first();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sites WHERE business_id = ?').bind(b.id),
        env.DB.prepare('UPDATE experiments SET running = 0, ended = ? WHERE business_id = ? AND running = 1').bind(now, b.id),
      ]);
      await syncShortLink(env, b.name, false);
      await audit(env, b.id, me.id, 'unpublished', 'Web page taken offline.', now);
      if (wasRunning) await audit(env, b.id, me.id, 'experiment', 'A/B test ended (page went offline).', now);
      return json(200, { ok: true });
    }
    if (sub === '/experiment' && m === 'POST') {
      const out = await startExperiment(env, b.id, body, now); if (out.error) return reply(out);
      await audit(env, b.id, me.id, 'experiment', 'A/B test started: half the visitors see version B.', now);
      return json(200, { experiment: await experimentStats(env, b.id) });
    }
    if (sub === '/experiment' && m === 'DELETE') {
      const out = await endExperiment(env, b.id, body.winner); if (out.error) return reply(out);
      await audit(env, b.id, me.id, 'experiment', `A/B test ended. ${out.winner === 'b' ? 'Version B is now your page.' : 'Your page stays as it was.'}`, now);
      return json(200, { experiment: await experimentStats(env, b.id) });
    }
    if (sub === '/signups' && m === 'DELETE') {
      await env.DB.prepare('DELETE FROM signups WHERE business_id = ? AND email = ?').bind(b.id, str(body.email, 254).toLowerCase()).run();
      await audit(env, b.id, me.id, 'signup_removed', 'One email removed from the list.', now);
      return json(200, { ok: true });
    }
    if (sub === '/export' && m === 'GET') {
      const all = async (sql) => (await env.DB.prepare(sql).bind(b.id).all()).results;
      const data = { format: 'founder-export.v1', exported: new Date(now).toISOString(), business: b, caps: await all('SELECT kind, monthly_usd FROM caps WHERE business_id = ?'),
        work: await all('SELECT * FROM work_items WHERE business_id = ?'), meter: await all('SELECT * FROM meter WHERE business_id = ?'), audit: await all('SELECT * FROM audit WHERE business_id = ?'),
        signups: await all('SELECT email, at FROM signups WHERE business_id = ?'), visits: await all('SELECT day, n FROM visits WHERE business_id = ?'),
        // Everything delete removes is exported too, so "Download my data" really is everything.
        messages: await all('SELECT role, content, at FROM messages WHERE business_id = ?'), draft: await all('SELECT data, offline, updated FROM drafts WHERE business_id = ?'),
        site: await all('SELECT data, published FROM sites WHERE business_id = ?'), experiments: await all('SELECT b_data, running, started, ended, winner FROM experiments WHERE business_id = ?'),
        experiment_counts: await all('SELECT variant, visits, signups FROM exp_counts WHERE business_id = ?') };
      return json(200, data, { 'content-disposition': `attachment; filename="${b.name}-export.json"` });
    }
    if (!sub && m === 'DELETE') {
      if (body.confirm !== b.name) return err(400, 'confirm_name');
      await syncShortLink(env, b.name, false);
      await env.DB.batch(['work_items', 'meter', 'audit', 'caps', 'drafts', 'messages', 'sites', 'signups', 'visits', 'experiments', 'exp_counts'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE business_id = ?`).bind(b.id))
        .concat([env.DB.prepare('DELETE FROM businesses WHERE id = ?').bind(b.id),
          env.DB.prepare('INSERT INTO name_holds (name, until) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET until = excluded.until').bind(b.name, now + HOLD_MS)]));
      return json(200, { deleted: true });
    }
  }

  r = p.match(/^\/api\/work\/([\w-]+)\/(approve|reject|run|retry)$/);
  if (r && m === 'POST') {
    const w = await env.DB.prepare('SELECT w.*, b.status AS b_status FROM work_items w JOIN businesses b ON b.id = w.business_id WHERE w.id = ? AND b.user_id = ?').bind(r[1], me.id).first();
    if (!w) return err(404, 'not_found');
    return reply(r[2] === 'reject' ? await reject(env, me, w, now) : r[2] === 'retry' ? await retry(env, me, w, now) : r[2] === 'approve' ? await approve(env, me, w, body.hash, now) : await runNow(env, me, w, now));
  }
  return err(404, 'not_found');
}
