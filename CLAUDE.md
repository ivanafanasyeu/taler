# taler

A private, single-user app that forecasts savings from planned transactions. The code is public.

- Read `docs/plan.md` for scope, stack, data rules and the current step. Do not add features outside the current step.
- Read `SECURITY.md` before touching the server, the database, login or anything that renders data. Change a rule's status only when its code and test are in the same pull request.

## Rules

- This repository is public. Never write real balances, account names, the owner's domain or personal details in code, tests, docs or commit messages. Use invented data.
- Never use `--no-verify`, and never weaken `scripts/leak-check.sh` to get a commit through. If a check stops you, fix the cause or ask.
- Money is whole cents in the item's own currency. No floating point arithmetic on amounts except when converting with an exchange rate, then round once.
- The forecast is pure code: no network, no database, and today's date is passed in.
- Few tests: the main flows, the money calculations and what `SECURITY.md` relies on. Not every detail.
- No code comments, except for a rule that the code, names and types cannot show.
- In `src/web`, `pages` use `components`, which use `hooks` and `helpers` (no React). Everything that talks to a server or stands in for one is in `api`.
- Shared types and the API contract change in their own pull request, before the work that depends on them.

## Working in parallel

- One agent, one worktree, one branch, one pull request. `.worktreeinclude` copies the local ignored files.
- Stay inside the part you were given. If you need a change elsewhere, say so in the pull request.
- An agent that did not write the code reviews it. The owner merges.

## Checks

- `pnpm typecheck`, `pnpm format:check`, `pnpm lint`, `pnpm test` and `pnpm test:e2e` run on every pull request. The last one builds the app and needs Chrome.
- `pnpm format` formats the code.
- `pnpm demo` opens the app with invented data. The production build has no demo.
- `pnpm db:generate` writes a migration after a change in `src/server/db/schema.ts`. Deploying runs new migrations.
- Vercel deploys only `main` by itself. Test locally. Ask for a preview only when a change could harm the owner's real data.
- `pnpm test:hooks` tests the git hooks.
- `pnpm leak-check` checks the whole history.
- `pnpm test:workflows` checks that GitHub Actions are pinned and read-only.
