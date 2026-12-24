import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });

describe('failed sign-in cleanup', () => {
  test('a failed sign-in clears the one-time state cookie', async () => {
    const r = await worker.fetch(new Request(`${O}/auth/done?s=x`, { headers: { cookie: 'flisk_founder_state=abc' } }), env());
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/?signin=failed');
    const cleared = r.headers.getSetCookie().find((c) => c.startsWith('flisk_founder_state='));
    expect(cleared).toContain('Max-Age=0');
  });
});
