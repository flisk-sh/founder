// Is the live site working? The deploy workflow runs this before and after a deploy, and rolls back when a deploy broke it.
// Usage: bun scripts/check-live.mjs [https://founder.flisk.si]
// It does not look at any wording, so changing the page copy can never trigger a rollback.
// Exit code: 0 working, 1 broken, 2 could not tell (Cloudflare asked the runner to prove it is a person, or rate limited it).
import { appendFileSync } from 'node:fs';

const SITE = 'https://founder.flisk.si';

class Unknown extends Error {}

// One pass over the pages that must work. Returns the list of problems (empty: all good). Throws Unknown when blocked.
export async function problems(base, fetchImpl = fetch) {
  const found = [];
  const get = async (path) => {
    let r;
    try {
      r = await fetchImpl(new Request(new URL(path, base), { redirect: 'manual', headers: { 'user-agent': 'founder-deploy-check' } }));
    } catch (e) {
      found.push(`${path}: no answer (${e?.message || e})`);
      return null;
    }
    if (r.status === 429 || r.headers.get('cf-mitigated')) throw new Unknown(`${path}: blocked with ${r.status}`);
    return r;
  };
  const expect = async (path, status) => {
    const r = await get(path);
    if (r && r.status !== status) found.push(`${path}: ${r.status}, expected ${status}`);
    return r;
  };

  const home = await expect('/', 200);
  if (home?.status === 200) {
    const html = await home.text();
    if (!html.includes('href="/auth/start"')) found.push('/: no sign-in link');
    if (!html.includes('<h1')) found.push('/: no headline');
    // Every script of our own that the page asks for must be there.
    for (const [, src] of html.matchAll(/<script[^>]*\ssrc="(\/[^"/][^"]*)"/g)) await expect(src, 200);
  }
  await expect('/openapi.json', 200);
  await expect('/api/me', 401);
  // A page nobody published: answering 404 means the database was asked and answered.
  await expect('/s/no-such-page-check', 404);
  const start = await expect('/auth/start', 302);
  if (start?.status === 302 && !String(start.headers.get('location')).startsWith('https://login.flisk.si/')) found.push('/auth/start: does not go to login.flisk.si');
  return found;
}

// Tries again for a while, because a new version takes a few seconds to reach every Cloudflare location.
export async function check(base, { fetchImpl = fetch, attempts = 6, waitMs = 10_000, log = console.log } = {}) {
  let last = [];
  for (let i = 1; i <= attempts; i++) {
    try {
      last = await problems(base, fetchImpl);
    } catch (e) {
      if (!(e instanceof Unknown)) throw e;
      log(`could not check: ${e.message}`);
      return 'unknown';
    }
    if (!last.length) return 'ok';
    log(`attempt ${i} of ${attempts}:\n  ${last.join('\n  ')}`);
    if (i < attempts) await new Promise((r) => setTimeout(r, waitMs));
  }
  return 'broken';
}

if (import.meta.main) {
  const result = await check(process.argv[2] || SITE, { attempts: Number(process.env.CHECK_ATTEMPTS || 6) });
  console.log(`live check: ${result}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `result=${result}\n`);
  process.exit({ ok: 0, broken: 1, unknown: 2 }[result]);
}
