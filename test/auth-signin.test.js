import { expect, spyOn, test } from 'bun:test';
import worker from '../src/index.js';
import { signinError } from '../web/src/client.js';

test('a failed sign-in clears the state cookie and points at a readable error', async () => {
  const warn = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    for (const [query, reason] of [
      ['s=test-state', 'missing_token'],
      ['s=test-state&flisk_token=invalid', 'invalid_token'],
      ['s=wrong-state&flisk_token=invalid', 'state_mismatch'],
    ]) {
      warn.mockClear();
      const res = await worker.fetch(new Request('http://localhost/auth/done?' + query, {
        headers: { cookie: 'fdr_state=test-state' },
      }), {});
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('/?signin=failed');
      expect(res.headers.getSetCookie()).toEqual(['fdr_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0']);
      expect(warn.mock.calls).toEqual([['signin_failed', reason]]);
    }
  } finally {
    warn.mockRestore();
  }
});

test('signinError reads only the signin failure marker', () => {
  expect(signinError('?signin=failed')).toBe('Sign-in did not finish. Please try again.');
  expect(signinError('?source=link&signin=failed')).toBe('Sign-in did not finish. Please try again.');
  expect(signinError('?signin=success')).toBeNull();
  expect(signinError('?other=failed')).toBeNull();
  expect(signinError('')).toBeNull();
});
