// founder.flisk.si: the private cabinet. Sign-in through login.flisk.si, data in D1, the page built from web/ with Astryx.
import { authRoute, isSignOut, session } from './auth.js';
import { api, apiError, json } from './api.js';
import { OPENAPI } from './openapi.js';
import { landingHtml, PREVIEW_HEADERS } from './preview.js';
import { APP_CSS_PATH, APP_JS_PATH, appAsset } from './app.js';
import { hasSite, siteRoute, siteTarget } from './site.js';
import { nightly } from './nightly.js';
import { homeAsset, homeHtml } from './home.js';
import { ICON_SVG, TOUCH_PNG_BASE64 } from './icon.js';

const CSP = "default-src 'self'; script-src 'self' https://flisk.si https://flisk.sh; style-src 'self' 'unsafe-inline' https://flisk.si; font-src 'self' https://flisk.si https://raw.githubusercontent.com; img-src 'self' data: https://flisk.si; connect-src 'self' https://flisk.si https://flisk.sh https://analytics.flisk.si; frame-src 'self' https://chat.flisk.si; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://analytics.flisk.si";
const SECURE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000; includeSubDomains', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'cross-origin-opener-policy': 'same-origin', 'content-security-policy': CSP };
const withSecure = (res) => { const out = new Response(res.body, res); for (const [k, v] of Object.entries(SECURE)) if (!out.headers.has(k)) out.headers.set(k, v); return out; };

// Browsers ask for /favicon.ico on every page; without one that request answered with the 404 page. The icon is the file delivered from flisk-emoji (src/icon.js).
const TOUCH_PNG = Uint8Array.from(atob(TOUCH_PNG_BASE64), (c) => c.charCodeAt(0));
const FAVICON_HEADERS = { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' };

export const shell = (signedIn) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script defer data-domain="founder.flisk.si" src="https://flisk.sh/a.js"></script>
<title>Founder · Flisk</title><meta name="description" content="A private cabinet that runs a small app business. Nothing spends, sends or ships without your approval.">
<meta name="robots" content="${signedIn ? 'noindex, nofollow' : 'index, follow'}"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="service-desc" type="application/openapi+json" href="/openapi.json"><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2"><link rel="stylesheet" href="${APP_CSS_PATH}"></head><body>
<script src="https://flisk.si/assets/bar.js" data-product="Founder" data-icon="founder" data-accent="#2563eb" data-siblings="Grow,Chat,Fleet" defer></script>
<div id="root"></div><script type="module" src="${APP_JS_PATH}"></script></body></html>`;
const html = (body) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    // A name under app.flisk.si that is not one of our published pages may be a site deployed with ship.flisk.si.
    // Ship answers for it as it is (no cabinet headers); a 404 from ship falls back to our own "not online yet" page.
    const host = url.hostname.match(/^([a-z0-9-]{3,40})\.app\.flisk\.si$/);
    if (host && env.SHIP && !(await hasSite(env, host[1]).catch(() => true))) {
      const shipped = await env.SHIP.fetch(req).catch(() => null);
      if (shipped && shipped.status !== 404) return shipped;
    }
    const res = await route(req, env, url, p).catch((e) => {
      // Logged so `wrangler tail` shows why; the visitor only gets a plain error. No request data (cookies, bodies) is logged.
      console.error('server_error', req.method, p, e?.stack || String(e));
      return apiError(500, 'server_error');
    });
    return withSecure(res);
  },
  // Cron: one overnight idea per started business, as a proposal only (see nightly.js).
  async scheduled(_event, env) { console.log('nightly', JSON.stringify(await nightly(env))); },
};

const SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://founder.flisk.si/</loc></url>\n</urlset>\n';

async function route(req, env, url, p) {
  const site = siteTarget(url); if (site) return siteRoute(req, env, url, site);
  // app.flisk.si itself only exists for the *.app.flisk.si certificate: send people to the cabinet.
  if (url.hostname === 'app.flisk.si') return Response.redirect('https://founder.flisk.si/', 301);
  const asset = appAsset(p) || homeAsset(p); if (asset) return asset;
  // A tab that was opened as one account changes nothing of another that was switched to later (flisk-sh/connectors ADR 0133, rule 3).
  const shown = req.headers.get('x-flisk-account') || (isSignOut(p) && url.searchParams.get('as'));
  const now = shown && await session(req, env);
  if (now && now.id !== shown) return isSignOut(p) ? new Response(null, { status: 302, headers: { location: '/app' } }) : apiError(409, 'account_switched');
  const a = await authRoute(req, env, url); if (a) return a;
  if (p === '/favicon.ico' || p === '/icon.svg') return new Response(ICON_SVG, { headers: FAVICON_HEADERS });
  if (p === '/apple-touch-icon.png') return new Response(TOUCH_PNG, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
  if (p === '/robots.txt') return new Response('User-agent: *\nAllow: /$\nDisallow: /app\nDisallow: /api/\nDisallow: /auth/\n\nSitemap: https://founder.flisk.si/sitemap.xml\n', { headers: { 'content-type': 'text/plain' } });
  // The one page a search engine may list; the cabinet needs a sign-in.
  if (p === '/sitemap.xml') return new Response(SITEMAP, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  // The machine-readable API description (only routes that exist; see test/openapi.test.js).
  if (p === '/openapi.json' && req.method === 'GET') return json(200, OPENAPI);
  const me = await session(req, env);
  if (p.startsWith('/api/')) return me ? api(req, env, url, me) : apiError(401, 'sign_in');
  const pv = p.match(/^\/app\/b\/([\w-]+)\/preview$/);
  if (pv) {
    const row = me && await env.DB.prepare('SELECT b.name, d.data FROM businesses b JOIN drafts d ON d.business_id = b.id WHERE b.id = ? AND b.user_id = ?').bind(pv[1], me.id).first();
    return row ? new Response(landingHtml(row.name, JSON.parse(row.data)), { headers: PREVIEW_HEADERS }) : new Response('Not found', { status: 404 });
  }
  if (p === '/' || p === '/app' || p.startsWith('/app/')) {
    if (p !== '/' && !me) return new Response(null, { status: 302, headers: { location: '/auth/start' } });
    // Signed out, the home page is plain HTML (src/home.js). Signed in, it is the cabinet.
    if (!me) return html(homeHtml({ signinFailed: url.searchParams.get('signin') === 'failed' }));
    return html(shell(true));
  }
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script defer data-domain="founder.flisk.si" src="https://flisk.sh/a.js"></script><title>Page not found · Founder</title>
<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.5 "Flisk Sans",system-ui,sans-serif;background:#f6efe7;color:#4a2c16;text-align:center}a{color:#8a4b1c;font-weight:600}</style></head>
<body><main><h1 style="font-size:28px;font-weight:450;letter-spacing:-.016em">This page does not exist</h1><p>The link may be old or mistyped.</p><p><a href="/">Go to the Founder home page</a></p></main></body></html>`, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
