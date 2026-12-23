# Privacy

<!-- gel:privacy facts=307d8442 -->

This page says what this app stores and who it talks to. GEL wrote it from what the code does, so it only lists what the code shows. Where GEL could not read a fact, the page says so.

## What is stored

The database holds these tables and fields:

- `audit`: action, at, business_id, detail, user_id
- `businesses`: created, id, idea, name, north_star, one_liner, status, user_id, vision
- `caps`: business_id, kind, monthly_usd
- `drafts`: business_id, data, offline, updated
- `exp_counts`: business_id, signups, variant, visits
- `experiments`: b_data, business_id, ended, running, started, winner
- `messages`: at, business_id, content, role
- `meter`: at, business_id, cost_usd, kind, note
- `name_holds`: name, until
- `signups`: at, business_id, email
- `sites`: business_id, data, published
- `users`: created, id, login
- `visits`: business_id, day, n
- `work_items`: body, business_id, cost_usd, created, decided, finished, hash, id, kind, result, source, spend_kind, status, title, verified

## Cookies

The app sets this cookie:

- `__Host-flisk_founder`: GEL could not read how long it is kept

## Other services

The code calls or loads these hosts:

- analytics.flisk.si
- flisk.sh (a script: flisk.sh/a.js)
- flisk.si (a script: flisk.si/assets/bar.js, flisk.si/assets/footer.js)
- flisk.si and raw.githubusercontent.com (the typefaces Flisk Sans and JetBrains Mono: the stylesheet comes from flisk.si, the font files from GitHub, so GitHub receives your IP address)

The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.

## Signing in

Sign-in goes through login.flisk.si (GitHub).

## What is public

- No origin check: the page sends no referrer, so browsers post with Origin: null, and a public sign-up form has nothing to protect.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/founder/issues.

Last generated: 2026-12-23
