import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import worker from '../../src/index.js';
import { d1 } from '../../test/d1.js';

const env = { DB: d1(), SESSION_SECRET: 'browser-fixture', DEV_LOGIN: '1' };
const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (req) => worker.fetch(req, env) });
const origin = 'http://localhost:' + server.port;
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(origin + '/auth/dev?login=demo');
  const create = await context.request.post(origin + '/api/businesses', {
    headers: { origin },
    data: { name: 'acme', one_liner: 'A test business', north_star: 'Paying customers' },
  });
  assert.equal(create.ok(), true);
  const { id } = await create.json();
  const cabinet = origin + '/app/b/' + id;
  const api = origin + '/api/businesses/' + id;

  await page.goto(origin + '/app/b/does-not-exist');
  await page.getByRole('heading', { name: 'This business could not be found.' }).waitFor();
  assert.equal(await page.getByText('Loading…', { exact: true }).count(), 0);
  assert.equal(await page.getByText('not_found', { exact: true }).count(), 0);
  const back = page.getByRole('link', { name: 'Back to my businesses' });
  assert.equal(await back.getAttribute('href'), '/app');
  await back.click();
  await page.waitForURL(origin + '/app');
  await page.getByRole('button', { name: 'Start', exact: true }).waitFor();

  let attempts = 0;
  await page.route(api, (route) => {
    attempts++;
    return attempts === 1 ? route.fulfill({ status: 500, json: { error: 'server_error' } }) : route.continue();
  });
  await page.goto(cabinet);
  const failure = page.getByRole('heading', { name: 'This business could not be loaded.' });
  await failure.waitFor();
  assert.equal(await page.getByText('server_error', { exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).waitFor();
  assert.equal(attempts, 2);
  assert.equal(await failure.count(), 0);

  await page.unroute(api);
  let releaseRetry;
  const pendingRetry = new Promise((resolve) => { releaseRetry = resolve; });
  attempts = 0;
  await page.route(api, async (route) => {
    if (++attempts === 1) return route.fulfill({ status: 500, json: { error: 'server_error' } });
    await pendingRetry;
    await route.fulfill({ status: 401, json: { error: 'sign_in' } });
  });
  await page.goto(cabinet);
  await failure.waitFor();
  const retried = page.waitForRequest(api);
  await page.getByRole('button', { name: 'Try again' }).click();
  await retried;
  const cancelled = page.waitForEvent('requestfailed', (request) => request.url() === api);
  try {
    await page.getByRole('button', { name: 'Add a business' }).click();
    await page.waitForURL(origin + '/app/new');
    await cancelled;
  } finally {
    releaseRetry();
  }
  assert.equal(page.url(), origin + '/app/new');
  assert.equal(await failure.count(), 0);
  console.log('Cabinet browser checks passed for missing, server failure, retry, success, and navigation during retry.');
} finally {
  await browser?.close();
  server.stop();
}
