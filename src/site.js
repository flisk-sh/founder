// gel:no-site-chrome serves the founder's own web page
// The owner's public web page: <name>.app.flisk.si (and /s/<name> on any host, for local dev).
// Only a page the owner put online (a finished "Put your web page online" job) is served. Free: it runs in this Worker.
// Visitors can leave an email ("tell me when it opens"); page views are counted per day, with no cookies and no IP stored.
import { landingHtml } from './preview.js';
import { shortHost, syncShortLink } from './shortlink.js';

const MAX_SIGNUPS = 2000;
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;
const PUBLIC_CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const page = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': PUBLIC_CSP, 'x-frame-options': 'DENY' } });
const day = (now) => new Date(now).toISOString().slice(0, 10);

// Which published name this request is for, and the path to post the form back to.
export function siteTarget(url) {
  const h = url.hostname.match(/^([a-z0-9-]{3,40})\.app\.flisk\.si$/);
  if (h) return { name: h[1], base: '' , rest: url.pathname };
  const p = url.pathname.match(/^\/s\/([a-z0-9-]{3,40})(\/.*)?$/);
  return p ? { name: p[1], base: `/s/${p[1]}`, rest: p[2] || '/' } : null;
}

export async function publish(env, b, now) {
  const d = await env.DB.prepare('SELECT data FROM drafts WHERE business_id = ?').bind(b.id).first();
  if (!d) return { ok: false, result: '', verified: 'There was no web page draft to put online. Nothing changed.' };
  await env.DB.prepare('INSERT INTO sites (business_id, data, published) VALUES (?, ?, ?) ON CONFLICT(business_id) DO UPDATE SET data = excluded.data, published = excluded.published').bind(b.id, d.data, now).run();
  const short = await syncShortLink(env, b.name, true);
  return { ok: true, result: `Your web page is online at https://${b.name}.app.flisk.si${short === 'on' ? ` (short link: ${shortHost(b.name)})` : ''}. Visitors can leave their email there.`, verified: 'Online now. You can take it offline at any time.' };
}

// True when a published page of ours has this name (ours wins over anything deployed with ship).
export async function hasSite(env, name) {
  return Boolean(await env.DB.prepare('SELECT 1 AS x FROM businesses b JOIN sites s ON s.business_id = b.id WHERE b.name = ?').bind(name).first());
}

export async function siteRoute(req, env, url, t, now = Date.now(), rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) {
  const row = await env.DB.prepare('SELECT b.id, b.name, s.data FROM businesses b JOIN sites s ON s.business_id = b.id WHERE b.name = ?').bind(t.name).first();
  if (!row) return page('<!doctype html><meta charset="utf-8"><title>Not here yet</title><p style="font:18px system-ui;text-align:center;margin-top:20vh">This page is not online yet.</p>', 404);
  const data = JSON.parse(row.data), form = `${t.base}/signup`;
  if (t.rest === '/signup' && req.method === 'POST') {
    // No origin check: the page sends no referrer, so browsers post with Origin: null, and a public sign-up form has nothing to protect.
    const f = await req.formData().catch(() => null);
    if (!f || f.get('website')) return Response.redirect(`${url.origin}${t.base || '/'}?thanks=1`, 303); // honeypot: quietly ignore bots
    const email = String(f.get('email') || '').trim().toLowerCase();
    if (!EMAIL.test(email)) return page(landingHtml(row.name, data, { form, note: 'Please check your email address and try again.' }), 400);
    const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM signups WHERE business_id = ?').bind(row.id).first()).n;
    if (n < MAX_SIGNUPS) {
      const ins = await env.DB.prepare('INSERT OR IGNORE INTO signups (business_id, email, at) VALUES (?, ?, ?)').bind(row.id, email, now).run();
      const v = String(f.get('v') || '');
      // The sign-up counts for the version the person saw, while a test is running.
      if ((ins.changes ?? ins.meta?.changes) && (v === 'a' || v === 'b')) await env.DB.prepare('UPDATE exp_counts SET signups = signups + 1 WHERE business_id = ? AND variant = ? AND EXISTS (SELECT 1 FROM experiments WHERE business_id = ? AND running = 1)').bind(row.id, v, row.id).run();
    }
    return Response.redirect(`${url.origin}${t.base || '/'}?thanks=1`, 303);
  }
  if (t.rest !== '/' || req.method !== 'GET') return page('Not found', 404);
  await env.DB.prepare('INSERT INTO visits (business_id, day, n) VALUES (?, ?, 1) ON CONFLICT(business_id, day) DO UPDATE SET n = n + 1').bind(row.id, day(now)).run();
  // While an A/B test runs, half the visitors get version B. No cookie: the split is random on each open.
  const ex = await env.DB.prepare('SELECT b_data FROM experiments WHERE business_id = ? AND running = 1').bind(row.id).first();
  let shown = data, variant = '';
  if (ex) {
    variant = rand() < 0.5 ? 'a' : 'b';
    if (variant === 'b') shown = { ...data, ...JSON.parse(ex.b_data) };
    await env.DB.prepare('INSERT INTO exp_counts (business_id, variant, visits) VALUES (?, ?, 1) ON CONFLICT(business_id, variant) DO UPDATE SET visits = visits + 1').bind(row.id, variant).run();
  }
  return page(landingHtml(row.name, shown, { form, variant, note: url.searchParams.get('thanks') ? 'Thank you! We will tell you when we open.' : '' }));
}

export async function siteStats(env, bid, now) {
  const s = await env.DB.prepare('SELECT published FROM sites WHERE business_id = ?').bind(bid).first();
  const since = day(now - 6 * 864e5);
  const v = await env.DB.prepare('SELECT SUM(n) AS week FROM visits WHERE business_id = ? AND day >= ?').bind(bid, since).first();
  const all = await env.DB.prepare('SELECT SUM(n) AS total FROM visits WHERE business_id = ?').bind(bid).first();
  const signups = (await env.DB.prepare('SELECT email, at FROM signups WHERE business_id = ? ORDER BY at DESC LIMIT 200').bind(bid).all()).results;
  const totalRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM signups WHERE business_id = ?').bind(bid).first();
  const days = (await env.DB.prepare('SELECT day, n FROM visits WHERE business_id = ? AND day >= ? ORDER BY day').bind(bid, day(now - 83 * 864e5)).all()).results;
  return { published: s?.published || null, visits_week: v?.week || 0, visits_total: all?.total || 0, signups, signups_total: totalRow?.n || 0, days };
}

// The A/B test as the owner sees it: version B's words and the counts for each version.
export async function experimentStats(env, bid) {
  const ex = await env.DB.prepare('SELECT b_data, running, started, ended, winner FROM experiments WHERE business_id = ?').bind(bid).first();
  if (!ex) return null;
  const rows = (await env.DB.prepare('SELECT variant, visits, signups FROM exp_counts WHERE business_id = ?').bind(bid).all()).results;
  const one = (v) => { const r = rows.find((x) => x.variant === v); return { visits: r?.visits || 0, signups: r?.signups || 0 }; };
  return { running: Boolean(ex.running), started: ex.started, ended: ex.ended, winner: ex.winner, b: JSON.parse(ex.b_data), a_counts: one('a'), b_counts: one('b') };
}

// Start a test: needs a page that is online. Only the headline, sub-line and button of version B are set, as plain text (escaped when shown).
export async function startExperiment(env, bid, b, now) {
  const site = await env.DB.prepare('SELECT 1 FROM sites WHERE business_id = ?').bind(bid).first();
  if (!site) return { http: 409, error: 'page_not_online' };
  const clip = (v, n) => String(v ?? '').trim().slice(0, n);
  const bd = { headline: clip(b.headline, 90), sub: clip(b.sub, 200), cta: clip(b.cta, 30) };
  if (!bd.headline && !bd.sub && !bd.cta) return { http: 400, error: 'variant_empty' };
  for (const k of Object.keys(bd)) if (!bd[k]) delete bd[k];
  await env.DB.batch([
    env.DB.prepare('INSERT INTO experiments (business_id, b_data, running, started, ended, winner) VALUES (?, ?, 1, ?, NULL, NULL) ON CONFLICT(business_id) DO UPDATE SET b_data = excluded.b_data, running = 1, started = excluded.started, ended = NULL, winner = NULL').bind(bid, JSON.stringify(bd), now),
    env.DB.prepare('DELETE FROM exp_counts WHERE business_id = ?').bind(bid),
    env.DB.prepare("INSERT INTO exp_counts (business_id, variant) VALUES (?, 'a'), (?, 'b')").bind(bid, bid),
  ]);
  return { ok: true };
}

// End the test. Choosing B makes B the page for everyone; choosing A (or nothing) leaves the page as it was.
export async function endExperiment(env, bid, winner) {
  const ex = await env.DB.prepare('SELECT b_data FROM experiments WHERE business_id = ? AND running = 1').bind(bid).first();
  if (!ex) return { http: 409, error: 'no_test' };
  const w = winner === 'b' ? 'b' : 'a';
  const stmts = [env.DB.prepare('UPDATE experiments SET running = 0, ended = ?, winner = ? WHERE business_id = ?').bind(Date.now(), w, bid)];
  if (w === 'b') {
    const site = await env.DB.prepare('SELECT data FROM sites WHERE business_id = ?').bind(bid).first();
    if (site) {
      const merged = JSON.stringify({ ...JSON.parse(site.data), ...JSON.parse(ex.b_data) });
      stmts.push(env.DB.prepare('UPDATE sites SET data = ? WHERE business_id = ?').bind(merged, bid), env.DB.prepare('UPDATE drafts SET data = ? WHERE business_id = ?').bind(merged, bid));
    }
  }
  await env.DB.batch(stmts);
  return { ok: true, winner: w };
}
