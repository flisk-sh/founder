import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });

describe('favicon', () => {
  test('/favicon.ico answers with an SVG icon instead of the 404 page', async () => {
    const r = await worker.fetch(new Request(O + '/favicon.ico'), env());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    expect(await r.text()).toContain('<svg');
  });

  test('/favicon.ico serves valid SVG colours, not percent-encoded fills', async () => {
    const r = await worker.fetch(new Request(O + '/favicon.ico'), env());
    const body = await r.text();
    expect(body).toContain("fill='#2563eb'");
    expect(body).toContain("fill='#ffffff'");
    expect(body).not.toContain('%23');
  });

  test('the cabinet page declares its own icon', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    expect(await r.text()).toContain('<link rel="icon" href="data:image/svg+xml,');
  });

  test('the cabinet page icon link decodes to the same valid colours (no double encoding)', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    const html = await r.text();
    const m = html.match(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)"/);
    expect(m).not.toBeNull();
    const decoded = decodeURIComponent(m[1]);
    expect(decoded).toContain("fill='#2563eb'");
    expect(decoded).toContain("fill='#ffffff'");
    expect(html).not.toContain('%2523');
  });
});
