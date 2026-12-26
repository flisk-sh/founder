import { expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const get = (address) => worker.fetch(new Request(address), { DB: d1(), SESSION_SECRET: 'test-secret' });

test('the sitemap lists the home page and robots.txt names the sitemap', async () => {
  const r = await get('https://founder.flisk.si/sitemap.xml');
  expect([r.status, r.headers.get('content-type')]).toEqual([200, 'application/xml; charset=utf-8']);
  expect(Array.from((await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1])).toEqual(['https://founder.flisk.si/']);
  expect(await (await get('https://founder.flisk.si/robots.txt')).text()).toContain('\nSitemap: https://founder.flisk.si/sitemap.xml\n');
});

test("app.flisk.si does not serve Founder's sitemap", async () => {
  expect((await get('https://app.flisk.si/sitemap.xml')).status).toBe(301);
});
