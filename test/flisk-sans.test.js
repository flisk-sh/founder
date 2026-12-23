import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { shell } from '../src/index.js';
import { d1 } from './d1.js';

const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2">';
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', DEV_LOGIN: '1' });

describe('Flisk Sans', () => {
  test('the home page, the cabinet and the 404 page link the stylesheet', async () => {
    const home = await (await worker.fetch(new Request('http://localhost/'), env())).text();
    const missing = await (await worker.fetch(new Request('http://localhost/no-such-page'), env())).text();
    for (const html of [home, missing, shell(true)]) expect(html).toContain(LINK);
    expect(home).toContain('"Flisk Sans"');
  });
  test('the policy lets the font load from GitHub and keeps the old self-hosted theme fonts out of the bundle', async () => {
    const csp = (await worker.fetch(new Request('http://localhost/'), env())).headers.get('content-security-policy');
    expect(csp).toMatch(/style-src [^;]*https:\/\/flisk\.si/);
    expect(csp).toMatch(/font-src [^;]*https:\/\/raw\.githubusercontent\.com/);
    const css = readFileSync(new URL('../web/src/app.css', import.meta.url), 'utf8');
    expect(css).toContain('--font-family-body:"Flisk Sans"');
    expect(css).not.toMatch(/@font-face/);
    expect(readFileSync(new URL('../src/app.generated.js', import.meta.url), 'utf8')).not.toMatch(/@font-face|jetbrains-mono-latin/);
    expect(readFileSync(new URL('../web/astryx-themes.js', import.meta.url), 'utf8')).not.toContain('fonts.css');
  });
  test('the privacy page says GitHub receives the IP address', () => {
    // public/privacy/index.html is owned by another session (being removed), so only PRIVACY.md is checked here.
    expect(readFileSync(new URL('../PRIVACY.md', import.meta.url), 'utf8')).toContain('GitHub receives your IP address');
  });
});
