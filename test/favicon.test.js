import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { ICON_SVG } from '../src/icon.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });

describe('favicon', () => {
  test('/favicon.ico answers with an SVG icon instead of the 404 page', async () => {
    const r = await worker.fetch(new Request(O + '/favicon.ico'), env());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    expect(await r.text()).toBe(ICON_SVG);
  });

  test('/icon.svg serves the delivered icon file', async () => {
    const r = await worker.fetch(new Request(O + '/icon.svg'), env());
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    expect(await r.text()).toBe(ICON_SVG);
  });

  test('the touch icon is a cached 180x180 PNG', async () => {
    const r = await worker.fetch(new Request(O + '/apple-touch-icon.png'), env());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toBe('public, max-age=86400');
    const b = new Uint8Array(await r.arrayBuffer());
    expect(Array.from(b.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    expect([v.getUint32(16), v.getUint32(20)]).toEqual([180, 180]);
  });

  test('the cabinet page declares its own icon', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    expect(await r.text()).toContain('<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">');
  });
});
