# taler

A small private web app that shows how much money you will have in the future. You enter your savings accounts and planned transactions, and a chart shows how the balance changes if you spend now, later or not at all.

**Status:** early. The repository setup is done and the app itself is not built yet. The steps are in [docs/plan.md](docs/plan.md).

## Set up

```sh
brew install betterleaks
git config core.hooksPath .githooks
cp .env.example .env
cp .private-words.example .private-words
```

`npm install` also turns the hooks on. They stop commits and pushes that contain secrets, private words, data files or a personal email address. See [SECURITY.md](SECURITY.md).

Public commits show your email address, so use the noreply one from [GitHub's email settings](https://github.com/settings/emails):

```sh
git config user.email "ID+NAME@users.noreply.github.com"
```

## How it is built

The code is written mostly by Claude agents working in parallel, with a person deciding and approving. [CLAUDE.md](CLAUDE.md) holds the rules they follow.

## Licence

[MIT](LICENSE)
