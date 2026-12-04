import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

describe('auth session cookie', () => {
  test('a cookie that is not valid percent-encoding is treated as signed out', async () => {
    const env = { DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' };
    const headers = { cookie: 'fdr_s=%E0%A4%A' };

    const home = await worker.fetch(new Request('http://localhost/', { headers }), env);
    expect(home.status).toBe(200);
    expect(home.headers.get('content-type')).toContain('text/html');

    const me = await worker.fetch(new Request('http://localhost/api/me', { headers }), env);
    expect(me.status).toBe(401);
    expect(await me.json()).toEqual({ error: 'sign_in' });
  });
});
