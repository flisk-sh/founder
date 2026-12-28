import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';
import { DEFAULT_CAPS, fitsCap } from '../src/policy.js';
import { HOME_JS, HOME_JS_PATH, RIBBON_DARK, RIBBON_LIGHT, homeHtml } from '../src/home.js';

const O = 'http://localhost';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });
const text = (r) => r.text();
const strip = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');

describe('signed-out home page', () => {
  test('is plain HTML with one sign-in link and says plainly that sign-in is GitHub only', async () => {
    const r = await worker.fetch(new Request(O + '/'), env());
    expect(r.status).toBe(200);
    const html = await text(r);
    expect(html).toContain('<h1>Your company, in one click</h1>');
    expect(html).toContain('href="/auth/start"');
    expect(html).toContain('Sign in with GitHub');
    expect(strip(html)).toContain('For now you sign in with GitHub');
    expect(strip(html)).toContain('Sign-in with email is coming soon');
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

  test('the limit shown comes from the real defaults, and the promises match the code', () => {
    const t = strip(homeHtml()).replace(/\s+/g, ' ');
    expect(t).toContain(`used $0 of $${DEFAULT_CAPS.llm}`);
    // A job that would go over the limit cannot start, and a limit of 0 means never.
    expect(fitsCap('llm', DEFAULT_CAPS.llm + 1, {}, DEFAULT_CAPS).ok).toBe(false);
    expect(fitsCap('ads', 0.01, {}, DEFAULT_CAPS).ok).toBe(false);
    expect(fitsCap('mail', 0.01, {}, DEFAULT_CAPS).ok).toBe(false);
    expect(t).toContain('does not send email, take payments or run ads yet');
  });

  test('the page stays short: under 150 words outside the sample window', () => {
    const html = homeHtml();
    const out = html.slice(0, html.indexOf('<div class="stage">')) + html.slice(html.indexOf('<section class="dark">'));
    const words = strip(out).split(/\s+/).filter(Boolean).length;
    expect(words).toBeLessThan(150);
  });

  test('the sample asks first, then shows the plan, and shows the plan when JavaScript is off', () => {
    const html = homeHtml();
    expect(html).toContain('data-make>Make my plan</button>');
    // Analytics must see a press, or a visitor who tried the sample looks like one who left at once.
    expect(html).toContain('data-flisk-event="sample_plan" data-make');
    expect(html).toContain('data-step="ask"');
    expect(html).toContain('<noscript><style>.win[data-step] [data-plan]{display:block!important}');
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

  test('the result of "Make my plan" shows the real plan: its description, goal and every job except publishing', async () => {
    const { offlineOnboard } = await import('../src/brain.js');
    const plan = offlineOnboard('A family pizzeria near the train station');
    const html = homeHtml();
    const t = strip(html);
    expect(t).toContain(plan.vision);
    expect(t).toContain(plan.north_star);
    for (const task of plan.tasks) {
      if (task.kind === 'publish') expect(t).not.toContain(task.title);
      else expect(t).toContain(task.title);
    }
    // The plan is inside the part shown after the click, and the no-JavaScript style shows that same part.
    expect(html.indexOf(plan.vision)).toBeGreaterThan(html.indexOf('data-plan>'));
    expect(html).toContain('.win[data-step] [data-plan]{display:block!important}');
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
    const c = (await worker.fetch(new Request(O + '/auth/dev?login=alice'), e)).headers.getSetCookie().find((x) => x.startsWith('flisk_founder=')).split(';')[0];
    const html = await text(await worker.fetch(new Request(O + '/', { headers: { cookie: c } }), e));
    expect(html).toContain('/_app/');
    expect(html).toContain('noindex');
    expect(html).not.toContain('Your company, in one click');
  });

  test('the backgrounds are inline images: no extra request, allowed by the page policy', () => {
    const html = homeHtml();
    for (const r of [RIBBON_LIGHT, RIBBON_DARK]) {
      expect(r.startsWith('url("data:image/svg+xml,')).toBe(true);
      expect(html).toContain(r);
      expect(decodeURIComponent(r)).not.toMatch(/<script|<image|href=/);
    }
    expect(html).not.toMatch(/url\(["']?https?:/);
  });
});

test('the title names Flisk and the share image is 1200x630', async () => {
  const { homeHtml } = await import('../src/home.js');
  const html = homeHtml();
  expect(html).toMatch(/<title>[^<]*Flisk/);
  expect(html).toContain('<meta property="og:image" content="https://founder.flisk.si/og.png">');
  const png = Buffer.from(await Bun.file(new URL('../public/og.png', import.meta.url)).arrayBuffer());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});
