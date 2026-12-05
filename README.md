# founder

**founder.flisk.si**: a private cabinet that runs a small app business. Founder proposes the work; you approve every task and every dollar.

## What the MVP does

- **Idea to company:** type one sentence. Founder drafts the one-liner, vision, north star, a landing page and the first five tasks. All proposals; the business starts paused.
- **Chat with your company:** answers about the business and turns requests into proposed tasks. It cannot spend, send or deploy.
- **Approved tasks run:** research and drafts are done by the model; each result says what was really checked. Builds and deploys say plainly they were not done (fleet is not connected yet).
- **Website draft:** rendered from escaped data in a sandboxed frame. Not published.

- Sign in with GitHub through [login.flisk.si](https://login.flisk.si). Each person sees only their own businesses; anyone else gets 404.
- Start a business: claim a name (`<name>.app.flisk.si`, `<name>.flisk.si`, `<name>@app.flisk.si` are reserved; not live yet). It starts **paused**.
- Scorecard: north star, GEL score, revenue, spend against caps.
- Tasks: proposed → approved or rejected. An approval covers one exact item (SHA-256 of its text, kind and cost) once.
- Budgets: monthly caps for AI models, ads, hosting and email. An approved amount is reserved at once, so two approvals cannot pass a cap together. Ads start at $0 (off).
- **STOP** cancels everything queued. Start needs a north star.
- Activity log of every decision. Export everything as JSON; delete with the name typed (the name is held 30 days).

Not yet: real builds and deploys through fleet, mail, payments, ads. Those are the open issues.

## Safety

- Strict CSP (scripts only from this site and flisk.si), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, no referrer.
- Changes need a same-origin `Origin` header and a JSON body, so a cross-site form cannot act with your cookie.
- Session cookie is HMAC-signed, `HttpOnly`, `Secure`, 14 days. `/auth/dev` works only on localhost with `DEV_LOGIN=1`.
- Reserved names (product names like `login`, `chat`, `www`) can never be claimed.

## Run it

```bash
cd web && bun install && bun run build   # Astryx page -> src/app.generated.js (committed)
bun test
bun run dev                              # http://localhost:8799 (INFERENCE_KEY=... for real model drafts)
```

## Business Dashboard Loading and Error Handling

### Problem Statement

Business information is loaded asynchronously from the API. Clear loading, error, and success states keep the dashboard understandable while a request is pending or unavailable. Without them, users can see a blank page or an indefinite loading message, may not know how to recover from a failed request, or may be shown business information that does not match the route they opened.

### Original Issues

- The loading message did not match the required text.
- The error screen did not match the required message and button labels.
- API errors could expose raw internal error codes.
- Invalid business routes could fall back to the first business.
- Multiple simultaneous requests could cause race conditions and stale data.
- Retry and error transitions needed better handling.

### Solution Implemented

- Shows **“Loading business information...”** while business information is being requested.
- Shows **“Unable to load this business”**, a friendly error message, and **Retry** / **Back to dashboard** actions when loading fails.
- Shows the business dashboard when the API returns business data successfully.
- Converts HTTP 400, 404, and 500 responses to user-friendly messages; network failures receive a connection-specific message. Unknown API error codes are not shown verbatim.
- Retry clears the previous error and makes a fresh request. Success displays the dashboard; failure returns to the error state.
- Back to dashboard navigates to `/app`, the existing dashboard route.
- Missing, malformed, unknown, or unauthorized business IDs do not silently select the first business. Invalid requests are safely encoded, and unavailable or unauthorized businesses receive the API's 404 response.
- Sequences requests and invalidates outstanding work during effect cleanup so stale responses cannot overwrite current data or loading/error state.

### Technical Implementation

- **`web/src/App.jsx`** connects the business hook to the dashboard and resolves the current route without substituting a default business for an invalid business route.
- **`web/src/useBusiness.js`** manages loading, error, retry, and successful data state; it also sequences concurrent requests and invalidates them during cleanup.
- **`web/src/client.js`** turns unsuccessful HTTP responses into API errors with friendly messages instead of exposing unknown internal error codes.
- **`web/src/BusinessLoadState.jsx`** renders the loading and error views with their required text and wires the retry and dashboard navigation actions.
- **`web/src/routes.js`** distinguishes business routes from the normal `/app` dashboard route and prevents invalid business paths from falling back to the first business.

### Testing and Verification

- Focused business loading, UI state, API error, and route tests: **14 passed**.
- Complete automated test suite: **78 passed**.
- Production build: **successful**.
- `git diff --check`: **successful**.
- Browser end-to-end testing and a separate type-check have not yet been performed.

## Deploy (the owner's call)

Create the D1 database `founder`, put its id in `wrangler.toml`, set `SESSION_SECRET`, then run `bun run deploy`. It applies `schema.sql` to the remote database first (`bun run db:apply`, safe to repeat: every statement is `IF NOT EXISTS`) and then runs `bunx wrangler@4 deploy`. Do not deploy with `wrangler deploy` alone: a table added since the last deploy would be missing and its pages would answer 500. Add `https://founder.flisk.si` to login.flisk.si's allowed origins.
