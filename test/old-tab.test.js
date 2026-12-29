// Two accounts in one browser: a page that was opened as one of them shows and changes nothing after a switch (src/index.js).
import { expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { ORIGIN, signIn } from './session.js';

const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', PUBLIC_ORIGIN: ORIGIN });
const cookieOf = async (e, login, id) => (await signIn(e, { login, id })).done.headers.getSetCookie().find((c) => c.startsWith('__Host-flisk_founder=')).split(';')[0];
const send = (e, path, cookie, as, method = 'GET') => worker.fetch(new Request(ORIGIN + path, { method, headers: { cookie, origin: ORIGIN, 'content-type': 'application/json', ...(as && { 'x-flisk-account': as }) }, body: method === 'GET' ? undefined : '{"idea":"a small bakery in town"}' }), e);

test('after a switch the old tab reads, makes and signs out nothing', async () => {
  const e = env();
  await cookieOf(e, 'ada', 1);
  const ben = await cookieOf(e, 'ben', 2);
  expect((await send(e, '/api/me', ben, 'gh_1')).status).toBe(409);
  const made = await send(e, '/api/onboard', ben, 'gh_1', 'POST');
  expect(made.status).toBe(409);
  expect((await made.json()).error).toBe('account_switched');
  expect(e.DB.raw.query('SELECT id FROM businesses').all()).toEqual([]);
  const out = await send(e, '/auth/signout?as=gh_1', ben);
  expect(out.headers.get('location')).toBe('/app');
  expect(out.headers.get('set-cookie')).toBeNull();
});

test('its own page, and a page from before this check, go on; the switch opens the picker', async () => {
  const e = env(), ben = await cookieOf(e, 'ben', 2);
  expect((await (await send(e, '/api/me', ben, 'gh_2')).json()).user.login).toBe('ben');
  expect((await send(e, '/api/me', ben)).status).toBe(200);
  expect((await send(e, '/auth/signout?as=gh_2', ben)).headers.get('set-cookie')).toContain('Max-Age=0');
  expect((await send(e, '/auth/signout', ben)).headers.get('set-cookie')).toContain('Max-Age=0');
  const to = new URL((await send(e, '/auth/start?switch=1', ben)).headers.get('location'));
  expect(to.searchParams.get('prompt')).toBe('select_account');
});
