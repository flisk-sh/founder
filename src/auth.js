// Sign-in through login.flisk.si and the signed session cookie: both live in the shared flisk-session.js.
import { fliskSession } from './flisk-session.js';

export const auth = fliskSession({ slug: 'founder', days: 14, donePath: '/auth/done' });

// The shared file needs the site's address. A copy that does not set it uses the address of the request.
export const siteOf = (env, req) => (env.PUBLIC_ORIGIN ? env : { ...env, PUBLIC_ORIGIN: new URL(req.url).origin });

// Rows are named gh_<GitHub number>, as they always were.
const rowId = (id) => `gh_${id}`;

// { id, login } of the signed-in person, or null.
export async function session(req, env, now = Date.now()) {
  const u = await auth.read(req, siteOf(env, req), now);
  return u ? { id: rowId(u.id), login: u.login } : null;
}
// Was this change sent by a page of this site?
export const fromOurPages = (req, env) => auth.fromOurPages(req, siteOf(env, req));

// A number for a local dev name, far above any real GitHub account number, so the two never meet.
const devId = (login) => 1e10 + [...login].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1e9, 7);

/** /auth/out is the old address of sign-out. */
export const isSignOut = (path) => path === '/auth/signout' || path === '/auth/out';

export async function authRoute(req, env, url, now = Date.now()) {
  const p = url.pathname, site = siteOf(env, req);
  const local = env.DEV_LOGIN === '1' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (p === '/auth/start' && local) return new Response(null, { status: 302, headers: { location: '/auth/dev?login=demo' } });
  if (p === '/auth/start') return auth.start(req, site, { next: '/app' });
  if (p === '/auth/done') {
    const { user, next } = await auth.done(req, site, now);
    if (!user) {
      console.warn('signin_failed');
      return auth.failed(site, '/?signin=failed');
    }
    return finish(env, site, user, next, now);
  }
  // Local development only: never on a real host, and only when DEV_LOGIN is set.
  if (p === '/auth/dev' && local) {
    const login = (url.searchParams.get('login') || 'dev').replace(/[^A-Za-z0-9-]/g, '').slice(0, 39) || 'dev';
    return finish(env, site, { login, id: devId(login) }, '/app', now);
  }
  if (isSignOut(p)) return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': auth.signOut(site) } });
  return null;
}
async function finish(env, site, who, next, now) {
  await env.DB.prepare('INSERT INTO users (id, login, created) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET login = excluded.login').bind(rowId(who.id), who.login, now).run();
  return auth.finish(site, who, next === '/' ? '/app' : next, now);
}
