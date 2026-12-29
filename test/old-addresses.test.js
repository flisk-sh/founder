// The old addresses go on working after the move to one address for one kind of page (flisk-sh/.github docs/adr/0019).
import { expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { ORIGIN, signIn } from './session.js';

test('/auth/out still signs out, but not the account that was switched to', async () => {
  const e = { DB: d1(), SESSION_SECRET: 'test-secret', PUBLIC_ORIGIN: ORIGIN };
  const cookie = (await signIn(e, { login: 'ben', id: 2 })).done.headers.getSetCookie().find((c) => c.startsWith('__Host-flisk_founder=')).split(';')[0];
  const get = (path) => worker.fetch(new Request(ORIGIN + path, { headers: { cookie } }), e);
  for (const path of ['/auth/signout', '/auth/out']) {
    expect((await get(path)).headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await get(path + '?as=gh_1')).headers.get('set-cookie')).toBeNull();
  }
});
