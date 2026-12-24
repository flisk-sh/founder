# flisk-sh/founder

## Cloudflare deploy token

`CLOUDFLARE_API_TOKEN` is managed by `flisk-sh/secrets`. Never create or paste one, and never ask for one in a chat or issue. To turn on rotation for this repository, or to change its permissions, follow https://github.com/flisk-sh/secrets/blob/main/AGENTS.md.

## Deploy and rollback

A merge to main deploys. The deploy checks the live site and rolls back by itself when it broke it: do not ask a person to deploy or roll back. The checks are listed in `.github/workflows/deploy.yml`. Rehearse a rollback by running the Deploy workflow with `drill`. Details: https://github.com/flisk-sh/.github/blob/main/docs/adr/0001-release-and-rollback.md
