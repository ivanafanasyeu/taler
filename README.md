# taler

A small private web app that shows how much money you will have in the future. You enter your savings accounts and planned transactions, and a chart shows how the balance changes if you spend now, later or not at all.

**Status:** early. Login works, but there is no forecast yet. The steps are in [docs/plan.md](docs/plan.md).

## Set up

```sh
brew install betterleaks
corepack enable
pnpm install
cp .env.example .env
cp .private-words.example .private-words
pnpm dev
```

The app opens at http://localhost:5173 in Chrome or Firefox. You need Node 24. To log in locally, run `pnpm setup-code` and put the hash in `.env`.

`pnpm install` also turns the git hooks on. They stop commits and pushes that contain secrets, private words, data files or a personal email address. See [SECURITY.md](SECURITY.md).

Public commits show your email address, so use the noreply one from [GitHub's email settings](https://github.com/settings/emails):

```sh
git config user.email "ID+NAME@users.noreply.github.com"
```

## How it is built

The code is written mostly by Claude agents working in parallel, with a person deciding and approving. [CLAUDE.md](CLAUDE.md) holds the rules they follow.

## Licence

[MIT](LICENSE)
