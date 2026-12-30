import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { checkName, fitsCap } from '../src/policy.js';

const O = 'http://localhost';
function env() { return { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' }; }
async function signIn(e, login) {
  const r = await worker.fetch(new Request(`${O}/auth/dev?login=${login}`), e);
  return r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder=')).split(';')[0];
}
const req = (e, c, path, method = 'GET', body, origin = O) => worker.fetch(new Request(O + path, { method, headers: { cookie: c, origin, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
async function setup() {
  const e = env(), a = await signIn(e, 'alice'), b = await signIn(e, 'bob');
  const r = await req(e, a, '/api/businesses', 'POST', { name: 'acme', one_liner: 'x', north_star: 'Paying customers' });
  return { e, a, b, id: (await r.json()).id };
}

describe('names', () => {
  test('valid, reserved, invalid', () => {
    expect(checkName('Acme')).toEqual({ name: 'acme' });
    expect(checkName('login').error).toBe('name_reserved');
    expect(checkName('ab').error).toBe('name_invalid');
    expect(checkName('a--b').error).toBe('name_invalid');
    expect(checkName('chat.flisk.si').error).toBe('name_invalid');
  });
  test('a taken or held name comes with names that are free', async () => {
    const { e, a, b, id } = await setup();
    await req(e, b, '/api/businesses', 'POST', { name: 'acme-2' });
    const taken = await (await req(e, b, '/api/businesses', 'POST', { name: 'acme' })).json();
    expect(taken.suggestions).toEqual(['acme-3', 'acme-4', 'acme-5']);
    await req(e, a, `/api/businesses/${id}`, 'DELETE', { confirm: 'acme' });
    const held = await (await req(e, b, '/api/businesses', 'POST', { name: 'acme' })).json();
    expect(held.suggestions).toEqual(['acme-3', 'acme-4', 'acme-5']);
  });
  test('duplicate and held names are refused', async () => {
    const { e, a, b, id } = await setup();
    expect((await (await req(e, b, '/api/businesses', 'POST', { name: 'acme' })).json()).error).toBe('name_taken');
    await req(e, a, `/api/businesses/${id}`, 'DELETE', { confirm: 'acme' });
    expect((await (await req(e, b, '/api/businesses', 'POST', { name: 'acme' })).json()).error).toBe('name_held');
  });
});

describe('privacy', () => {
  test('another user gets 404 for my business and my work', async () => {
    const { e, b, id, a } = await setup();
    expect((await req(e, b, `/api/businesses/${id}`)).status).toBe(404);
    const w = await (await req(e, a, `/api/businesses/${id}/work`, 'POST', { kind: 'research', title: 't', cost_usd: 1 })).json();
    expect((await req(e, b, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).status).toBe(404);
  });
  test('no session means 401, cross-site post means 403, form post means 415', async () => {
    const { e, a, id } = await setup();
    expect((await req(e, '', '/api/me')).status).toBe(401);
    expect((await req(e, a, `/api/businesses/${id}/stop`, 'POST', {}, 'https://evil.example')).status).toBe(403);
    const r = await worker.fetch(new Request(`${O}/api/businesses/${id}/stop`, { method: 'POST', headers: { cookie: a, origin: O, 'content-type': 'application/x-www-form-urlencoded' }, body: 'x=1' }), e);
    expect(r.status).toBe(415);
  });
  test('a forged session cookie is ignored', async () => {
    const { e } = await setup();
    expect((await req(e, 'flisk_founder=gh_1%7Calice%7C99999999999999%7Cforged', '/api/me')).status).toBe(401);
  });
  test('a malformed session cookie counts as signed out, not a server error', async () => {
    const { e } = await setup();
    for (const bad of ['flisk_founder=%', 'flisk_founder=%E0%A4%A', 'flisk_founder=abc%ZZ']) {
      expect((await req(e, bad, '/api/me')).status).toBe(401);
      const page = await worker.fetch(new Request(`${O}/app`, { headers: { cookie: bad } }), e);
      expect(page.status).toBe(302);
      expect(page.headers.get('location')).toBe('/auth/start');
      expect((await worker.fetch(new Request(`${O}/`, { headers: { cookie: bad } }), e)).status).toBe(200);
    }
  });
  test('a failed sign-in clears the one-time state cookie', async () => {
    const e = env();
    const r = await worker.fetch(new Request(`${O}/auth/done?s=x`, { headers: { cookie: 'flisk_founder_state=abc' } }), e);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/?signin=failed');
    const cleared = r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder_state='));
    expect(cleared).toContain('Max-Age=0');
  });
  test('dev login only on localhost', async () => {
    const r = await worker.fetch(new Request('https://founder.flisk.si/auth/dev?login=x'), env());
    expect(r.status).toBe(404); expect(r.headers.getSetCookie().length).toBe(0);
  });
});

describe('approvals and caps', () => {
  test('approval must match the exact item', async () => {
    const { e, a, id } = await setup();
    const w = await (await req(e, a, `/api/businesses/${id}/work`, 'POST', { kind: 'engineering', title: 'pricing page', cost_usd: 2 })).json();
    expect((await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: 'nope' })).status).toBe(409);
    e.DB.raw.query('UPDATE work_items SET cost_usd = 900 WHERE id = ?').run(w.id); // changed behind the owner's back
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).json()).error).toBe('approval_mismatch');
  });
  test('approved spend is reserved and the cap holds', async () => {
    const { e, a, id } = await setup();
    const mk = async (c) => (await req(e, a, `/api/businesses/${id}/work`, 'POST', { kind: 'research', title: 't' + c, cost_usd: c })).json();
    const w1 = await mk(6), w2 = await mk(6); // default llm cap is $10
    expect((await req(e, a, `/api/work/${w1.id}/approve`, 'POST', { hash: w1.hash })).status).toBe(200);
    expect((await req(e, a, `/api/work/${w2.id}/approve`, 'POST', { hash: w2.hash })).status).toBe(402);
    expect((await req(e, a, `/api/work/${w1.id}/approve`, 'POST', { hash: w1.hash })).status).toBe(409);
  });
  test('ads are off until a cap is set', () => {
    expect(fitsCap('ads', 1, {}, { ads: 0 }).ok).toBe(false);
    expect(fitsCap('ads', 0, {}, { ads: 0 }).ok).toBe(true);
  });
  test('STOP cancels queued work and blocks approval; start needs a north star', async () => {
    const { e, a, id } = await setup();
    const w = await (await req(e, a, `/api/businesses/${id}/work`, 'POST', { kind: 'ops', title: 't', cost_usd: 1 })).json();
    await req(e, a, `/api/businesses/${id}/stop`, 'POST', {});
    expect((await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).status).toBe(409);
    await req(e, a, `/api/businesses/${id}/settings`, 'PUT', { north_star: '' });
    expect((await (await req(e, a, `/api/businesses/${id}/start`, 'POST', {})).json()).error).toBe('north_star_missing');
  });
});

describe('data', () => {
  test('export has everything, delete needs the name', async () => {
    const { e, a, id } = await setup();
    const ex = await (await req(e, a, `/api/businesses/${id}/export`)).json();
    expect(ex.format).toBe('founder-export.v1'); expect(ex.audit.length).toBeGreaterThan(0);
    // Every table that delete clears is in the export: the chat, the page draft and the other rows the README promises.
    for (const k of ['messages', 'draft', 'site', 'experiments', 'experiment_counts']) expect(Array.isArray(ex[k])).toBe(true);
    expect((await req(e, a, `/api/businesses/${id}`, 'DELETE', { confirm: 'nope' })).status).toBe(400);
    expect((await req(e, a, `/api/businesses/${id}`, 'DELETE', { confirm: 'acme' })).status).toBe(200);
    expect(e.DB.raw.query('SELECT COUNT(*) c FROM audit').get().c).toBe(0);
  });
  test('pages carry strict security headers', async () => {
    const r = await worker.fetch(new Request(`${O}/`), env());
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'self' https://analytics.flisk.si");
    expect(r.headers.get('content-security-policy')).toMatch(/font-src [^;]*https:\/\/flisk\.si/); // the shared bar's fonts
    expect(r.headers.get('content-security-policy')).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(r.headers.get('x-frame-options')).toBeNull();
  });
});

describe('web page online', () => {
  const form = (e, path, data, origin = O) => worker.fetch(new Request(O + path, { method: 'POST', redirect: 'manual', headers: { origin, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }), e);
  async function online() {
    const e = env(), a = await signIn(e, 'alice');
    const ob = await (await req(e, a, '/api/onboard', 'POST', { idea: 'A small bakery that delivers bread', name: 'bakery' })).json();
    const id = ob.id || ob.business?.id;
    await req(e, a, `/api/businesses/${id}/start`, 'POST', {});
    const d = await (await req(e, a, `/api/businesses/${id}`)).json();
    const w = d.work.find((x) => /web page online/i.test(x.title));
    return { e, a, id, w };
  }
  test('nothing is public until the owner approves the job', async () => {
    const { e, a, id, w } = await online();
    expect((await worker.fetch(new Request(`${O}/s/bakery`), e)).status).toBe(404);
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).json()).status).toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).json()).status).toBe('done');
    const r = await worker.fetch(new Request(`${O}/s/bakery`), e);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('name="email"');
  });
  test('sign-ups are saved once, bots and bad emails are not', async () => {
    const { e, a, id, w } = await online();
    await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash });
    await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {});
    expect((await form(e, '/s/bakery/signup', { email: 'Ann@Example.com' })).status).toBe(303);
    await form(e, '/s/bakery/signup', { email: 'ann@example.com' });
    await form(e, '/s/bakery/signup', { email: 'bot@example.com', website: 'x' });
    expect((await form(e, '/s/bakery/signup', { email: 'nope' })).status).toBe(400);
    await worker.fetch(new Request(`${O}/s/bakery`), e);
    const d = await (await req(e, a, `/api/businesses/${id}`)).json();
    expect(d.site.signups.map((s) => s.email)).toEqual(['ann@example.com']);
    expect(d.site.visits_week).toBeGreaterThan(0);
    expect(d.site.days[0].n).toBeGreaterThan(0);
  });
  test('owner can take it offline, and delete removes everything', async () => {
    const { e, a, id, w } = await online();
    await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash });
    await req(e, a, `/api/businesses/${id}/unpublish`, 'POST', {});
    expect((await worker.fetch(new Request(`${O}/s/bakery`), e)).status).toBe(404);
    await req(e, a, `/api/businesses/${id}`, 'DELETE', { confirm: 'bakery' });
    expect((await req(e, a, `/api/businesses/${id}`)).status).toBe(404);
  });
  test('after taking it offline, asking the assistant to publish again puts it back online', async () => {
    const { e, a, id, w } = await online();
    await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash });
    await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {});
    await req(e, a, `/api/businesses/${id}/unpublish`, 'POST', {});
    expect((await worker.fetch(new Request(`${O}/s/bakery`), e)).status).toBe(404);
    const chat = await (await req(e, a, `/api/businesses/${id}/chat`, 'POST', { text: 'Publish my web page again' })).json();
    expect(chat.proposed.title).toBe('Publish my web page again');
    expect((await (await req(e, a, `/api/work/${chat.proposed.id}/approve`, 'POST', { hash: chat.proposed.hash })).json()).status).toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).json()).status).toBe('done');
    expect((await worker.fetch(new Request(`${O}/s/bakery`), e)).status).toBe(200);
    // Taken offline again, then asked in plain words: "put my page online" must publish too, not run as a plain task.
    await req(e, a, `/api/businesses/${id}/unpublish`, 'POST', {});
    const again = await (await req(e, a, `/api/businesses/${id}/chat`, 'POST', { text: 'Please put my page online' })).json();
    expect((await (await req(e, a, `/api/work/${again.proposed.id}/approve`, 'POST', { hash: again.proposed.hash })).json()).status).toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).json()).status).toBe('done');
    expect((await worker.fetch(new Request(`${O}/s/bakery`), e)).status).toBe(200);
  });
});

describe('chosen names', () => {
  test('a taken chosen name is refused, not renamed', async () => {
    const e = env(), a = await signIn(e, 'alice'), b = await signIn(e, 'bob');
    await req(e, a, '/api/onboard', 'POST', { idea: 'A small bakery that delivers bread', name: 'bakery' });
    const r = await req(e, b, '/api/onboard', 'POST', { idea: 'Another bakery in town square', name: 'bakery' });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('name_taken');
  });
  test('unknown pages get a friendly page with a way home', async () => {
    const r = await worker.fetch(new Request(`${O}/nope`), env());
    expect(r.status).toBe(404);
    expect(await r.text()).toContain('href="/"');
  });
});

describe('start queues the approved jobs and the page runs them one at a time', () => {
  test('Start returns at once, then /run-next runs the jobs said yes to', async () => {
    const { e, a, id } = await setup();
    const d0 = await (await req(e, a, `/api/businesses/${id}`)).json();
    await req(e, a, '/api/businesses/' + id + '/stop', 'POST', {});
    // Stopped businesses refuse approvals, so approve while not yet started: use a fresh paused one.
    const ob = await (await req(e, a, '/api/onboard', 'POST', { idea: 'A small bakery that delivers bread', name: 'bakery' })).json();
    const bid = ob.id || ob.business?.id;
    const d = await (await req(e, a, `/api/businesses/${bid}`)).json();
    const w = d.work.find((x) => x.status === 'proposed');
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).json()).status).toBe('approved');
    // Start does not run anything itself: it answers at once and leaves the job queued.
    const s = await (await req(e, a, `/api/businesses/${bid}/start`, 'POST', {})).json();
    expect(s.queued).toBe(1);
    expect(s.ran).toBe(0);
    const queued = await (await req(e, a, `/api/businesses/${bid}`)).json();
    expect(queued.work.find((x) => x.id === w.id).status).toBe('approved');
    // One call runs one job; the next call finds nothing left.
    const one = await (await req(e, a, `/api/businesses/${bid}/run-next`, 'POST', {})).json();
    expect(one.ran).toBe(1);
    expect(['done', 'failed']).toContain(one.status);
    const after = await (await req(e, a, `/api/businesses/${bid}`)).json();
    expect(after.work.find((x) => x.id === w.id).status).not.toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${bid}/run-next`, 'POST', {})).json()).status).toBe('idle');
    expect(d0).toBeTruthy();
  });

  test('run-next refuses a business that is not started, and an approved job can be taken back', async () => {
    const { e, a, id } = await setup();
    const w = await (await req(e, a, `/api/businesses/${id}/work`, 'POST', { kind: 'research', title: 'Look around', body: 'List buyers.', cost_usd: 1 })).json();
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).json()).status).toBe('approved');
    expect((await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).status).toBe(409);
    expect((await (await req(e, a, `/api/work/${w.id}/reject`, 'POST', {})).json()).status).toBe('rejected');
    const after = await (await req(e, a, `/api/businesses/${id}`)).json();
    expect(after.work.find((x) => x.id === w.id).status).toBe('rejected');
    expect(after.spent.llm).toBe(0);
  });
});

describe('a job that did not work can be tried again', () => {
  test('retry puts a failed job back to waiting, only for its owner', async () => {
    const e = env(), a = await signIn(e, 'alice'), b = await signIn(e, 'bob');
    const ob = await (await req(e, a, '/api/onboard', 'POST', { idea: 'A small bakery that delivers bread', name: 'bakery' })).json();
    const id = ob.id || ob.business?.id;
    await req(e, a, `/api/businesses/${id}/start`, 'POST', {});
    const d = await (await req(e, a, `/api/businesses/${id}`)).json();
    // No model in tests, so a writing job fails.
    const w = d.work.find((x) => x.status === 'proposed' && !/web page online/i.test(x.title));
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: w.hash })).json()).status).toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).json()).status).toBe('failed');
    expect((await req(e, b, `/api/work/${w.id}/retry`, 'POST', {})).status).toBe(404);
    expect((await (await req(e, a, `/api/work/${w.id}/retry`, 'POST', {})).json()).status).toBe('proposed');
    expect((await req(e, a, `/api/work/${w.id}/retry`, 'POST', {})).status).toBe(409);
    const back = (await (await req(e, a, `/api/businesses/${id}`)).json()).work.find((x) => x.id === w.id);
    expect(back.status).toBe('proposed');
    expect(back.result).toBeFalsy();
    // The same approval works again.
    expect((await (await req(e, a, `/api/work/${w.id}/approve`, 'POST', { hash: back.hash })).json()).status).toBe('approved');
    expect((await (await req(e, a, `/api/businesses/${id}/run-next`, 'POST', {})).json()).status).toBe('failed');
  });
});

describe('app.flisk.si', () => {
  test('the bare host sends people to the cabinet', async () => {
    const r = await worker.fetch(new Request('https://app.flisk.si/anything'), env());
    expect(r.status).toBe(301);
    expect(r.headers.get('location')).toBe('https://founder.flisk.si/');
  });
});

describe('names under app.flisk.si that ship owns', () => {
  const at = (host) => new Request(`https://${host}/`);
  test('a name that is not one of our pages is handed to ship, and its answer is returned untouched', async () => {
    const e = { ...env(), SHIP: { fetch: async () => new Response('from ship', { status: 200, headers: { 'x-from': 'ship' } }) } };
    const r = await worker.fetch(at('hello-octo.app.flisk.si'), e);
    expect(await r.text()).toBe('from ship');
    expect(r.headers.get('content-security-policy')).toBeNull();
  });
  test('ship saying 404 falls back to our own "not online yet" page', async () => {
    const e = { ...env(), SHIP: { fetch: async () => new Response('nope', { status: 404 }) } };
    const r = await worker.fetch(at('hello-octo.app.flisk.si'), e);
    expect(r.status).toBe(404);
    expect(await r.text()).toContain('not online yet');
  });
  test('without the binding nothing changes', async () => {
    expect((await worker.fetch(at('hello-octo.app.flisk.si'), env())).status).toBe(404);
  });
});

describe('long input is refused, not cut', () => {
  test('an idea or chat message over the limit gets too_long and nothing is saved', async () => {
    const { e, a, id } = await setup();
    const idea = await req(e, a, '/api/onboard', 'POST', { idea: 'x'.repeat(501) });
    expect(idea.status).toBe(400);
    expect((await idea.json()).error).toBe('too_long');
    const chat = await req(e, a, `/api/businesses/${id}/chat`, 'POST', { text: 'y'.repeat(1001) });
    expect(chat.status).toBe(400);
    expect((await chat.json()).error).toBe('too_long');
    const after = await (await req(e, a, `/api/businesses/${id}`)).json();
    expect(after.messages.length).toBe(0);
  });
  test('exactly the limit is accepted', async () => {
    const { e, a, id } = await setup();
    const chat = await req(e, a, `/api/businesses/${id}/chat`, 'POST', { text: 'z'.repeat(1000) });
    expect(chat.status).toBe(200);
  });
});

describe('business numbers are real, not placeholders', () => {
  test('job totals count every job, and revenue is null when not tracked', async () => {
    const { e, a, id } = await setup();
    const now = Date.now();
    for (let i = 0; i < 120; i++) {
      await e.DB.prepare('INSERT INTO work_items (id, business_id, kind, title, body, spend_kind, cost_usd, status, hash, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(`w${i}`, id, 'research', `t${i}`, '', 'llm', 0, i < 30 ? 'done' : 'proposed', 'h', now + i).run();
    }
    const d = await (await req(e, a, `/api/businesses/${id}`)).json();
    expect(d.jobs).toEqual({ total: 120, done: 30 });
    expect(d.revenue).toBeNull();
  });
});
