import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { DEFAULT_CAPS, fitsCap } from '../src/policy.js';
import { HOME_JS, HOME_JS_PATH, RIBBON_DARK, RIBBON_LIGHT, RIBBON_SOFT, homeHtml } from '../src/home.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });
const text = (r) => r.text();
const strip = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');

describe('signed-out home page', () => {
  test('is plain HTML with one sign-in link and says plainly that sign-in is GitHub only', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    expect(r.status).toBe(200);
    const html = await text(r);
    expect(html).toContain('<h1>A helper that always asks first</h1>');
    expect(html).toContain('href="/auth/start"');
    expect(html).toContain('Sign in with GitHub');
    expect(strip(html)).toContain('you sign in with a free GitHub account');
    expect(strip(html)).toContain('Email sign-in is coming soon');
    // The cabinet bundle is not loaded for visitors who cannot use it yet.
    expect(html).not.toContain('/_app/');
    expect(html).toContain('<meta name="robots" content="index, follow">');
  });

  test('loads the shared bar and footer, and has no inline script (the policy only allows scripts from files)', () => {
    const html = homeHtml();
    expect(html).toContain('https://flisk.si/assets/bar.js');
    expect(html).toContain('https://flisk.si/assets/footer.js');
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const a of scripts) expect(a).toContain('src=');
  });

  test('page copy has no em-dash and no invented customers', () => {
    const t = strip(homeHtml());
    expect(t).not.toMatch(/[—–]/);
    expect(t).not.toMatch(/trusted by|customers love|testimonial/i);
  });

  test('a failed sign-in shows a notice and the normal page does not', async () => {
    const failed = await text(await worker.fetch(new Request(O + '/?signin=failed'), env()));
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Sign-in did not finish');
    expect(homeHtml()).not.toContain('role="alert"');
  });

  test('every number about limits comes from the real defaults', () => {
    const t = strip(homeHtml()).replace(/\s+/g, ' ');
    expect(t).toContain(`$${DEFAULT_CAPS.llm} a month`);
    expect(t).toContain(`used $0 of $${DEFAULT_CAPS.infra}`);
    expect(DEFAULT_CAPS.ads).toBe(0);
    expect(DEFAULT_CAPS.mail).toBe(0);
    expect(t).toContain('Advertising and emails start switched off');
    // "A job that would go over the limit cannot start. A limit of 0 means never."
    expect(fitsCap('llm', DEFAULT_CAPS.llm + 1, {}, DEFAULT_CAPS).ok).toBe(false);
    expect(fitsCap('ads', 0.01, {}, DEFAULT_CAPS).ok).toBe(false);
  });

  test('the sample jobs are the ones the offline plan really proposes', async () => {
    const { offlineOnboard } = await import('../src/brain.js');
    const real = offlineOnboard('a family pizzeria near the train station').tasks;
    const t = strip(homeHtml());
    for (const title of ['Describe your best customers', 'Write 3 posts for Facebook and Instagram', 'Choose your first prices']) {
      const task = real.find((x) => x.title === title);
      expect(task).toBeTruthy();
      expect(t).toContain(title);
      expect(t).toContain(task.body);
      expect(homeHtml()).toContain(`up to $${Number(task.cost_usd).toFixed(2).replace(/\.00$/, '')}`);
    }
  });

  test('the page script is served as its own cacheable file and is valid', async () => {
    expect(homeHtml()).toContain(`<script src="${HOME_JS_PATH}" defer></script>`);
    const r = await worker.fetch(new Request(O + HOME_JS_PATH), env());
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('javascript');
    expect(r.headers.get('cache-control')).toContain('immutable');
    expect(await text(r)).toBe(HOME_JS);
    expect(() => new Function(HOME_JS)).not.toThrow();
  });

  test('signed-in people still get the cabinet at /', async () => {
    const e = env();
    const c = (await worker.fetch(new Request(O + '/auth/dev?login=alice'), e)).headers.getSetCookie().find((x) => x.startsWith('fdr_s=')).split(';')[0];
    const html = await text(await worker.fetch(new Request(O + '/', { headers: { cookie: c } }), e));
    expect(html).toContain('/_app/');
    expect(html).toContain('noindex');
    expect(html).not.toContain('A helper that always asks first');
  });

  test('the backgrounds are inline images: no extra request, allowed by the page policy', () => {
    const html = homeHtml();
    for (const r of [RIBBON_LIGHT, RIBBON_SOFT, RIBBON_DARK]) {
      expect(r.startsWith('url("data:image/svg+xml,')).toBe(true);
      expect(html).toContain(r);
      expect(decodeURIComponent(r)).not.toMatch(/<script|<image|href=/);
    }
    expect(html).not.toMatch(/url\(["']?https?:/);
  });
});
