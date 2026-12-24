# founder

**founder.flisk.si**: a private cabinet that runs a small app business. Founder proposes the work; you approve every task and every dollar.

## What the MVP does

- **Idea to company:** type one sentence. Founder drafts the one-liner, vision, north star, a landing page and the first five tasks. All proposals; the business starts paused.
- **Chat with your company:** answers about the business and turns requests into proposed tasks. It cannot spend, send or deploy.
- **Approved tasks run:** research and drafts are done by the model; each result says what was really checked. Builds and deploys say plainly they were not done (fleet is not connected yet).
- **Website draft:** rendered from escaped data in a sandboxed frame. Not published.

- Sign in with GitHub through [login.flisk.si](https://login.flisk.si). Each person sees only their own businesses; anyone else gets 404.
- Start a business: claim a name. Once you put the web page online it is at `<name>.app.flisk.si`, and a short link `<name>.flisk.si` follows when Cloudflare sets it up. `<name>@app.flisk.si` for email is coming soon. It starts **paused**.
- Scorecard: north star, GEL score, revenue, spend against caps.
- Tasks: proposed → approved or rejected. An approval covers one exact item (SHA-256 of its text, kind and cost) once.
- Budgets: monthly caps for AI models, ads, hosting and email. An approved amount is reserved at once, so two approvals cannot pass a cap together. Ads start at $0 (off).
- **STOP** cancels everything queued. Start needs a north star.
- Activity log of every decision. Export everything as JSON; delete with the name typed (the name is held 30 days).

Not yet: real builds and deploys through fleet, mail, payments, ads. Those are the open issues.

## Safety

- Strict CSP: scripts only from this site, flisk.si and flisk.sh. The cabinet can be framed only by itself and analytics.flisk.si (`frame-ancestors 'self' https://analytics.flisk.si`). Public pages (`<name>.app.flisk.si`) use `frame-ancestors 'none'`. No referrer.
- Changes need an `Origin` header of this site and a JSON body, so a cross-site form cannot act with your cookie.
- The session cookie is `__Host-flisk_founder` (HMAC-signed, `HttpOnly`, `Secure`, 14 days); the sign-in cookie is `__Host-flisk_founder_state`. Both come from `src/flisk-session.js`, shared by Flisk sites: change it in flisk-sh/gel, never here. `PUBLIC_ORIGIN`, `SESSION_SECRET` and `LOGIN_PUBLIC_KEY` are its settings. `/auth/dev` works only on localhost with `DEV_LOGIN=1`.
- Reserved names (product names like `login`, `chat`, `www`) can never be claimed.

## Run it

```bash
cd web && bun install && bun run build   # Astryx page -> src/app.generated.js (committed)
bun test
bun run dev                              # http://localhost:8799 (INFERENCE_KEY=... for real model drafts)
```

## Deploy (the owner's call)

Create the D1 database `founder`, put its id in `wrangler.toml`, set `SESSION_SECRET`, then run `bun run deploy`. It applies `schema.sql` to the remote database first (`bun run db:apply`, safe to repeat: every statement is `IF NOT EXISTS`) and then runs `bunx wrangler@4 deploy`. Do not deploy with `wrangler deploy` alone: a table added since the last deploy would be missing and its pages would answer 500. Add `https://founder.flisk.si` to login.flisk.si's allowed origins.
