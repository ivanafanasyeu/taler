# Security

taler holds one person's finances, and its code is public. This file states the rules every change must follow. It is based on the [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/).

A rule is **Planned** until both the code and a test for it exist, then it becomes **In place**. Update the status in the same pull request. **By hand** means that no test can check it, so the owner and the reviewers do.

## What we protect

- Balances, account names and planned transactions.
- The login: passkeys, sessions and the one-time setup code.
- The database token and the owner's domain, which never appear in this repository.

There is one user. Anyone else who reaches the server must see nothing except the login page. The demo exists only on a local machine.

## Leaks through the repository

| Rule | Status |
| --- | --- |
| A commit is stopped if it contains a secret, a blocked file (`.env`, databases, keys, data exports), a private word, or a personal email address as its author | In place |
| A push repeats those checks on every outgoing commit | In place |
| GitHub repeats the checks on the whole history, because local hooks can be skipped. It can't check private words, which exist only on the owner's machine | In place |
| Tests, screenshots and the demo use invented data only | By hand |

## Database

| Rule | OWASP | Status |
| --- | --- | --- |
| Only the server can reach the database. Its token is a server environment variable, never one that is built into the web app | A01, A02 | In place |
| Production, previews and tests use separate databases and tokens. Tests use one in memory or in a temporary folder | A02 | By hand |
| Every query is parameterised. No SQL is built from strings | A05 | In place |
| Input is checked against a schema on the server before it reaches a query | A05 | In place |
| Session tokens and the setup code are stored only as hashes | A04 | In place |
| All traffic to the database is encrypted | A04 | In place |
| Exporting data requires a valid session, and the file is not kept on the server | A01 | In place |

## Login and sessions

| Rule | OWASP | Status |
| --- | --- | --- |
| Every API route requires a session unless it is on a short, tested list of public routes | A01 | In place |
| Login uses passkeys only. The server checks the address, the challenge and that the user was verified, and each challenge works once | A07 | In place |
| Registering the first passkey needs the setup code, which works once. After that, adding one needs a session, or a new code that replaces every old passkey and session | A07 | In place |
| Session tokens are random, last 90 days from the last use, and can all be ended at once | A07 | In place |
| The session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` and uses the `__Host-` prefix | A07 | In place |
| Login and setup attempts are rate limited | A07 | In place |

## Front end

| Rule | OWASP | Status |
| --- | --- | --- |
| A content security policy allows scripts and connections only from the app itself, and no page may embed the app. Inline styles are allowed, because Mantine needs them | A02, A05 | In place |
| Data is never inserted as raw HTML. `dangerouslySetInnerHTML`, `eval` and `innerHTML` are lint errors | A05 | In place |
| No token, balance or transaction is kept in `localStorage`, `sessionStorage` or a service worker cache | A04 | In place |
| Every request that changes data must come from the app's own address, checked on the server through the `Origin` header | A01 | In place |
| Responses with personal data are sent with `Cache-Control: no-store` | A04 | In place |
| Responses set HSTS, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` | A02 | In place |
| No analytics, third-party scripts or remote fonts | A03 | In place |

## Dependencies and builds

| Rule | OWASP | Status |
| --- | --- | --- |
| The lockfile is committed, versions are exact, and CI installs only from the lockfile | A03 | In place |
| Dependencies are audited on every pull request | A03 | In place |
| GitHub Actions are pinned to a full commit, and workflows get read-only access by default | A03, A08 | In place |

## Errors and logs

| Rule | OWASP | Status |
| --- | --- | --- |
| When a check fails or crashes, the request is refused | A10 | In place |
| Error responses never include stack traces, SQL or stored data | A10 | In place |
| Failed logins, new passkeys and ended sessions are logged | A09 | In place |
| Amounts, names, tokens and request bodies are never logged | A09 | In place |

## If a secret leaks

1. Replace it at the provider first. Removing it from git does not make it safe again.
2. End all sessions if the database token or a session token was exposed.
3. Then clean the history, and add a check that would have caught it.

If you replace a setup code, delete older production deployments in Vercel. Each deployment keeps the settings it was built with, so an old one would still accept an old code that was never used.

## Reporting a problem

Use **Security > Report a vulnerability** on this repository's GitHub page. Please do not open a public issue.
