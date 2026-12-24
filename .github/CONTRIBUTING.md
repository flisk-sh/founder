# Contributing

Thanks for looking at founder. The app is a Cloudflare Worker (`src/`) with a React page built by Vite (`web/`). Local development needs Bun (CI uses 1.4.4).

## Setup

```bash
cd web && bun install --frozen-lockfile && cd ..
```

## Build the page

The built page is committed as `src/app.generated.js`. Rebuild it after any change under `web/`:

```bash
cd web && bun run build
```

## Test

```bash
bun test
```

## Run locally

```bash
bun run dev   # http://localhost:8799, or set PORT=... to pick another port
```

Sign in at `/auth/dev?login=you` (local only, `DEV_LOGIN=1`). For real model drafts set `INFERENCE_KEY`; without it you get labelled offline drafts. Local data lives in `.dev.sqlite` (override with `DB_FILE`). Do not put real keys or tokens in the repo or in commits.

## Pull requests

- Keep a change to one concern and add or update a test that proves it.
- Schema changes go in `schema.sql`. Every statement there is `IF NOT EXISTS`, so re-applying it is safe; keep it that way.
- Security issues: see [SECURITY.md](SECURITY.md), not a public issue.
