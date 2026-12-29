import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { ORIGIN, signIn } from './session.js';

const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', PUBLIC_ORIGIN: ORIGIN });
const cookieOf = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));

describe('sign-in through login.flisk.si', () => {
  test('start goes to login.flisk.si, with a state cookie', async () => {
    const { start } = await signIn(env());
    const to = new URL(start.headers.get('location'));
    expect(to.origin).toBe('https://login.flisk.si');
    expect(to.searchParams.get('return')).toStartWith(`${ORIGIN}/auth/done?s=`);
    expect(cookieOf(start, '__Host-flisk_founder_state')).toContain('HttpOnly');
  });
  test('a good token signs in, lands in the cabinet and keeps the person row by GitHub number', async () => {
    const e = env();
    const { done } = await signIn(e);
    expect(done.status).toBe(302);
    expect(done.headers.get('location')).toBe('/app');
    const session = cookieOf(done, '__Host-flisk_founder');
    expect(session).toContain('Max-Age=1209600');
    expect(cookieOf(done, '__Host-flisk_founder_state')).toContain('Max-Age=0');
    expect(e.DB.raw.query('SELECT id, login FROM users').all()).toEqual([{ id: 'gh_7', login: 'alice' }]);
    const me = await worker.fetch(new Request(ORIGIN + '/api/me', { headers: { cookie: session.split(';')[0] } }), e);
    expect((await me.json()).user).toEqual({ id: 'gh_7', login: 'alice' });
  });
  test('a token made for another site, or an expired one, goes to ?signin=failed and writes nothing', async () => {
    for (const user of [{ exp: 1 }, { id: -3 }]) {
      const e = env();
      const { done } = await signIn(e, user);
      expect(done.headers.get('location')).toBe('/?signin=failed');
      expect(cookieOf(done, '__Host-flisk_founder')).toBeUndefined();
      expect(e.DB.raw.query('SELECT id FROM users').all()).toEqual([]);
    }
  });
  test('a sign-in this browser did not start is refused', async () => {
    const e = env();
    const { start } = await signIn(e);
    const state = new URL(new URL(start.headers.get('location')).searchParams.get('return')).searchParams.get('s');
    const r = await worker.fetch(new Request(`${ORIGIN}/auth/done?s=${state}&flisk_token=x`), { ...e });
    expect(r.headers.get('location')).toBe('/?signin=failed');
  });
  test('sign-out forgets the session', async () => {
    const r = await worker.fetch(new Request(ORIGIN + '/auth/signout'), env());
    expect(r.headers.get('location')).toBe('/');
    expect(cookieOf(r, '__Host-flisk_founder')).toContain('Max-Age=0');
  });
  test('a change from a page of another site is refused even with a good session', async () => {
    const e = env();
    const { done } = await signIn(e);
    const cookie = cookieOf(done, '__Host-flisk_founder').split(';')[0];
    const post = (origin) => worker.fetch(new Request(ORIGIN + '/api/onboard', { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: '{}' }), e);
    expect((await post('https://pages.flisk.si')).status).toBe(403);
    expect((await post(ORIGIN)).status).not.toBe(403);
  });
});
