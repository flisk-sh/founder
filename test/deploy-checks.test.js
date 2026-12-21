// The deploy workflow rolls a deploy back when these checks fail on the live site, so they must be true of this Worker.
import { describe, expect, test } from 'bun:test';
import worker from '../src/index.js';
import { d1 } from './d1.js';

const yml = await Bun.file(new URL('../.github/workflows/deploy.yml', import.meta.url)).text();
const block = yml.match(/\n {6}checks: \|\n((?: {8}.*\n)+)/)[1];
const checks = block.trim().split('\n').map((line) => line.trim().match(/^(\/\S*) (\d{3})(?: (.+))?$/).slice(1));
const env = () => ({ DB: d1(), SESSION_SECRET: 'test-secret', LOGIN_PUBLIC_KEY: '' });
const get = (e, path) => worker.fetch(new Request(`https://founder.flisk.si${path}`), e);

describe('the live checks of the deploy workflow', () => {
  test.each(checks)('%s answers %s', async (path, status, text = '') => {
    const res = await get(env(), path);
    expect(res.status).toBe(Number(status));
    if (res.status === 302) expect(res.headers.get('location').startsWith(text)).toBe(true);
    else if (res.status === 200) expect(await res.text()).toContain(text);
  });

  test('a broken database fails at least one of them, so a rollback can see it', async () => {
    const e = env();
    e.DB.raw.exec('DROP TABLE businesses');
    const statuses = await Promise.all(checks.map(([path]) => get(e, path).then((r) => r.status)));
    expect(statuses.some((status, i) => status !== Number(checks[i][1]))).toBe(true);
  });

  test('the deploy goes through the shared deploy-worker workflow, which runs safe-deploy', () => {
    expect(yml).toMatch(/uses: flisk-sh\/\.github\/\.github\/workflows\/deploy-worker\.yml@main$/m);
    expect(yml).toMatch(/drill: \$\{\{ inputs\.drill \|\| false \}\}/);
    expect(yml).toMatch(/database: false/);
  });

  test('INFERENCE_KEY is set after the deploy, from the org secret, never printed', () => {
    const after = yml.slice(yml.indexOf('after_deploy: |'));
    expect(after).toContain("printf '%s' \"$FLISK_INFERENCE_KEY\" | bunx wrangler@4 secret put INFERENCE_KEY");
    expect(yml).toContain('after_deploy_secret_name: FLISK_INFERENCE_KEY');
    expect(yml).toContain('AFTER_DEPLOY_SECRET: ${{ secrets.FLISK_INFERENCE_KEY }}');
  });
});
