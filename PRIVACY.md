# Privacy

<!-- gel:privacy facts=98a9a4f1 -->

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

The app sets these cookies:

- `__Host-flisk_founder`: kept for 14 days
- `__Host-flisk_founder_state`: kept for 600 seconds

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

Last generated: 2026-12-25

<!-- gel:wrote 0431cd8e 399c5dee 54135730 effc03e1 9b91e0a8 2a9f5e0f c6ba65ff 739ec7aa 005ee41a d78861cc 8bd715a8 196abc36 8da15089 15b52506 5250346a ab2dc7d0 1ba567f4 b7b3d53a 3ec476a8 9850c2ca 01a5a74f cf5a46ca 6678c2c7 752380ae bab86649 b3b64530 d8c3c23a 780c9a20 84cb2cdf 21a7eeaf 834b1946 67aee391 79737c4f 25828960 a6263196 -->
