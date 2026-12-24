# taler

A small private web app that shows how much money you will have in the future. You enter your accounts and planned income, expenses and transfers. A chart shows how your savings change, and what happens if you skip something.

![The demo: a forecast chart, two charts by category and planned items](docs/demo.png)

- **Forecast** of the total and of each account, for 3, 6 or 12 months, this year, or all time.
- **What if:** switch any planned item off and compare both futures on one chart.
- **Money put aside:** take an account out of the total and still see its own line.
- **Categories** with your own icons and colours, and a chart of where money comes from and where it goes.
- **Three currencies**, EUR, PLN and USD, with one total in EUR.
- **Passkey login** for one person, and an export of all data to a file.

The numbers in the screenshot are invented. The app is used privately, so there is no public link, but you can run all of it on your own computer.

## Run it

You need [Node 24](https://nodejs.org) and Git.

### The demo

```sh
git clone https://github.com/ivanafanasyeu/taler.git
cd taler
corepack enable
pnpm install
pnpm demo
```

If `corepack enable` is refused, run it with `sudo`, or as administrator on Windows.

The demo opens at http://localhost:5173/demo with invented data. It needs no database, login or settings, and forgets your changes when you reload.

### The full app

This also starts the server, with a SQLite file as its database. Use Chrome or Firefox on a device that can save passkeys, for example with Touch ID or Windows Hello. Safari can’t stay logged in on localhost.

1. Create the settings file:

   ```sh
   cp .env.example .env
   ```

2. Run `pnpm setup-code`. It prints a setup code and a value for `SETUP_CODE_HASH`. Put that value in `.env`, and keep the code for step 4.
3. Run `pnpm dev`, and open http://localhost:5173.
4. Enter the setup code, and save the passkey when your browser asks.

Your data is in `taler.db`. To start again, stop the app, delete that file and run `pnpm dev`. The same setup code works again.

### Tests

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
```

The last one runs the whole app in Chrome, with a virtual passkey.

## How it was built

This is an AI-first project. Claude agents wrote nearly all of the code, tests and documentation. A person set the goals, made the product decisions, tried the app and approved every merge.

1. **Plan first.** [docs/plan.md](docs/plan.md) holds the scope, the rules for the numbers and the steps. [CLAUDE.md](CLAUDE.md) holds the rules every agent follows, and [SECURITY.md](SECURITY.md) the security rules with their status.
2. **Contract before code.** The shared types and the API are agreed and merged first, so agents working at the same time don't make conflicting guesses. They are in [src/shared](src/shared).
3. **Agents in parallel.** Each agent gets one part, for example the forecast, the server or the screens. It works in its own git worktree and branch.
4. **Independent review.** Another agent, which did not write the code, tries to break it: it runs the app, writes its own version of the calculations and compares them on random data, and puts bugs back in to see if the tests notice.
5. **A person decides.** Every change is a pull request with automatic checks, and only the owner merges.

The reviews were worth it. They found, among others:

- Amounts that landed exactly on half a cent after a currency conversion were rounded the wrong way.
- A page left open could silently undo a change made on another device.
- A fix for one problem counted a new account twice for a moment, which a second review caught.

### Tools

| For | Used |
| --- | --- |
| AI agents | [Claude Code](https://claude.com/claude-code), with parallel subagents, git worktrees and project rules in `CLAUDE.md` |
| Web app | TypeScript, React, Vite, Mantine, uPlot |
| Server | Hono, Zod, SimpleWebAuthn |
| Data | SQLite, through Turso and Drizzle |
| Hosting | Vercel |
| Tests | Vitest, Playwright |
| Code quality | oxlint, oxfmt, GitHub Actions |
| Secrets | betterleaks, in git hooks and on GitHub |

## Privacy

The code is public, but the data is not. Git hooks stop a commit or push that contains a secret, a data file, a private word or a personal email address. GitHub checks the whole history again, except for the private words, which stay on the owner's computer.

To commit to a copy of this repository, install [betterleaks](https://github.com/betterleaks/betterleaks) and use a [GitHub noreply address](https://github.com/settings/emails). `pnpm install` turns the hooks on.

## Licence

[MIT](LICENSE)
