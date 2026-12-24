# Plan

As of 24 December 2026.

The app is called taler. The recommendation is a small single-page web app in TypeScript with a SQLite database, hosted on the free plans of Vercel and Turso. SQL fits this data better than Mongo. The forecast is calculated in the browser, so the chart can react immediately when you switch a planned expense on or off.

## Stage 1 scope

Stage 1 is done when you can log in, enter your accounts and planned transactions, and compare two futures on one chart.

| In stage 1 | Left for later |
| --- | --- |
| Accounts with a balance on a given date, entered by hand | Bank connections and imports |
| Planned income and spending, one-off or repeating, in a list with pages, a filter and sorting by date | Daily spending tracking |
| Transfers between your own accounts | Investment returns and interest |
| Chart of total balance and of each account, for 3, 6 or 12 months, this year, or all time | Text input and questions about your finances |
| Categories for income and for expenses, with a pie chart of each |  |
| “What if” switch: turn any planned item on or off and see both lines | Native iOS app |
| Passkey login with a long session | Exact bank exchange rates |
| Demo with invented data, for anyone who runs the code |  |

Stage 1 also covers accounts in EUR, PLN and USD with one combined total, shown in EUR by default. On a phone, you add the app to the home screen and it opens full screen, without browser borders.

Negative balances are allowed and drawn like any other value, with no warnings.

## Stack

Everything is TypeScript in one repository, so the app, the server and the forecast code share the same types.

| Part | Choice | Why |
| --- | --- | --- |
| Web app | React + Vite, single-page | You were right about SPA: a private app behind a login gains nothing from server rendering |
| UI library | Mantine | Forms, date pickers and dark mode are ready-made, see the comparison below |
| Chart | uPlot | Small canvas library made for time series |
| Server | Hono on Node, on Vercel | Very little code, and no server to maintain |
| Database | Turso, which is hosted SQLite | Tiny on disk, and plain SQL covers every query here |
| Database access | Drizzle | Typed queries and versioned migrations |
| Login | Passkey, through SimpleWebAuthn | Face ID or Touch ID, with no password to leak |
| Tests | Vitest, plus Playwright for a few full flows | The forecast rules need the most tests |

**Why not Mongo.** Accounts and planned transactions have fixed fields and refer to each other, which is what SQL is for. Mongo would add a separate database server without a benefit.

### Hosting

Vercel with Turso is the pick, because it is free and lets the app use the owner’s own domain. Railway needs its $5 plan for that. Confirmed on 24 December 2026.

| Option | Monthly price | What you get | Drawback |
| --- | --- | --- | --- |
| [Railway Free](https://docs.railway.com/pricing/free-trial) | Free, with $5 of usage included | App and database in one service, with a 0.5 GB disk that is kept | Sleeps after 5 to 10 idle minutes, so the first open is slower. No custom domain for the app |
| [Railway Hobby](https://railway.com/pricing.md) | $5 | The same setup, always on, with a 5 GB disk and 2 custom domains | Costs more than Fly.io |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) + [Turso Free](https://turso.tech/pricing) | Free | Your own domain, 1 million server calls a month and 5 GB of database | Two accounts, and Turso restores back only 1 day |
| [Netlify Free](https://netlify.com/pricing.md) + Turso Free | Free | The closest match to Vercel | 300 credits, and each live deploy uses 15 |
| [Fly.io](https://docs.fly.io/about/pricing) | About $2.35 | One small always-on machine with the SQLite file on a 1 GB disk | No free plan |
| [Hetzner server](https://costgoat.com/pricing/hetzner) | About €6 before VAT | A full server with 4 GB of memory for other projects too | You handle updates, HTTPS and backups |

Because Turso restores back only one day, the app gets an export button that saves all your data to a file. The code stays ordinary Node and SQLite, so it can move to Railway or another host later.

### UI library

Mantine is the pick, because this app is mostly forms, dates, amounts and lists, and Mantine ships all of those in one consistent set.

| Library | Good for this app | Drawback | Native iOS |
| --- | --- | --- | --- |
| [Mantine](https://mantine.dev) | Most parts ready-made, including number inputs, date pickers and form handling. No Tailwind needed | Looks like Mantine unless you theme it | No |
| [HeroUI](https://heroui.com) | Polished look out of the box, built on Tailwind | You assemble more of the form handling yourself | Yes, a separate library called HeroUI Native |
| [shadcn/ui](https://ui.shadcn.com) | Component code is copied into your repository, so you can change anything | You maintain that code yourself | No |

HeroUI would be the better pick if a native iOS app were certain. Even then the screens are written twice, because the web and native libraries are separate. A home-screen web app needs neither.

## Data and forecast rules

Five tables hold your finances and exchange rates. Five more serve the login: passkeys, sessions, used setup codes, login challenges and rate limits. The last two are tables because server functions on Vercel do not reliably share memory.

The exact fields are in `src/shared/model.ts`, the routes in `src/shared/api.ts`, and the input and output of the forecast in `src/shared/forecast.ts`.

| Table | Main fields |
| --- | --- |
| accounts | name, currency, whether the total counts it |
| balances | account, date, amount |
| categories | kind (income or expense), name, icon, colour |
| planned\_items | kind, name, amount, from account, to account, arriving amount, category, date, repeat rule, end date, enabled |
| rates | currency, how much one euro buys, date |

A planned item is income into an account, an expense from an account, or a transfer. A transfer goes to another of your accounts, or out of taler, for example when you take out cash.

1. Each account starts from its latest entered balance.
2. Planned items dated after that balance are applied day by day. Earlier ones are ignored, because the balance already includes them.
3. When reality differs from the plan, you enter a new balance and the forecast continues from there.
4. Items repeat weekly, monthly or yearly, at any interval. A monthly item on the 31st falls on the last day of shorter months.
5. Amounts are stored as whole cents in their own currency, and converted only for display. An item is always in the currency of its account. For a transfer between two currencies, you enter both amounts yourself.
6. Each planned item has an on/off switch in its table row, and the forecast uses only the items that are on. While any item is off, the chart shows a second, lighter line with everything switched on. The chart changes at once and the switch is saved in the background, with no save button. If saving fails, the switch goes back and the app says so.
7. A new account starts with the balance you enter, or 0. Its only balance can't be deleted. Without any accounts in it, the total is 0. An account has at most one balance per day.
8. An account's currency can't be changed. An account can be deleted once no planned item uses it.
9. An amount converted with an exchange rate is shown with “~” in front, such as ~1,250 EUR. This includes the total when any account counted in it is not in EUR.
10. Each account has a switch that takes it out of the total, for example for money you put aside. It keeps its own line in the chart, and its income and expenses still count in the pie charts. A transfer from a counted account to one that is not counted lowers the total.
11. Income and expenses have separate categories. You edit the name, icon and colour of each in the settings. An item without a category counts as “No category”. Deleting a category keeps its items.
12. Two pie charts show income and expenses by category, in EUR, for the chosen range. They count every time an item happens in that range. Transfers, money taken out of taler and items that are switched off do not count.
13. The pie charts can also look back: “this year” starts on 1 January, and “all” starts with the earliest planned item. The other ranges start today.

For example, with 10,000 today, 500 saved each month and a 3,000 vacation in month 6, the balance after 12 months is 13,000. With the vacation switched off it is 16,000. The chart shows both lines.

### Exchange rates

Rates come from [Frankfurter](https://frankfurter.dev), which is free, needs no key and publishes official central bank rates. The app uses those of the European Central Bank. It starts with 4.435 PLN and 1.0686 USD for 1 EUR, from 24 December 2026.

- When you open the app, the server checks the saved rates and fetches new ones if they are more than 7 days old. No scheduled job is needed.
- If Frankfurter is down, the app keeps using the last saved rates and shows their date. The database starts with the rates above, so there is always one.
- The total and the pie charts use today’s rate, because future rates can’t be known.
- Another currency can be added later as one more entry in a list.

### Chart ranges

The buttons are 3 months, 6 months, 12 months, this year and all. The chart opens on 12 months. It has a point for every day up to 6 months, for the end of every week up to 2 years, and for the end of every month beyond that. The first and last day are always there.

“All” runs to the last date in your planned items, and to at least 12 months from today. An item that repeats forever has no last date, so it does not stretch the chart by itself.

## Build steps

The work is seven steps, and the three in the middle can go to separate Claude agents.

```mermaid
flowchart TD
  A[1. Foundation] --> B[2. Forecast engine] & C[3. Server and data] & D[4. Screens and chart]
  B & C & D --> E[5. Put it together] --> F[6. Categories] --> G[7. Public release]
```

| Step | Done when |
| --- | --- |
| 1. Foundation | Git hooks and SECURITY.md are in place, an empty app is live on your domain, and you can log in with a passkey and stay logged in |
| 2. Forecast engine | Tests pass for every rule above, including month ends, leap years, transfers and mixed currencies |
| 3. Server and data | Every request without a session is refused, data survives a redeploy, rates refresh weekly, and export works |
| 4. Screens and chart | You can click through accounts, planned items and the chart on invented data |
| 5. Put it together | You enter your real accounts and see your own forecast |
| 6. Categories | You edit categories in the settings, choose one for each item, and see where money comes from and where it goes |
| 7. Public release | The repository is public, and anyone can run the app and its demo on their own computer by following the README. No link to the live app, and no demo on it |

### How the agents work together

- Step 1 saves this plan in the repository as `docs/plan.md`, so every Claude session works from the same text.
- Step 1 settles the shared types and the API first, because parallel agents otherwise make conflicting guesses.
- Each agent works in its own [git worktree](https://code.claude.com/docs/en/worktrees) and opens its own pull request.
- A second agent, which did not write the code, reviews each pull request. You approve the merge.
- Tests, type checks and linting run on every pull request.
- `CLAUDE.md` and short decision notes stay in the repository, so recruiters can see how the work was directed.

## Privacy with public code

The code is public, while your data stays only in your database.

- **One user.** The first passkey needs a one-time setup code that only you have. After that, registration is closed.
- **Long sessions.** You stay logged in for 90 days, renewed each time you use the app. You can end all sessions from the settings.
- **Lost device.** Your password manager keeps the passkey, so it is not tied to one device. You can also add more. If all are lost, you set a new setup code from your Vercel account. Each code works once, and using it replaces all old passkeys and sessions.
- **Fixed address.** Passkeys belong to one web address, so your own domain is connected before you register.
- **No secrets in the repository.** Keys and your domain live in environment variables. Git hooks check every commit and push for secrets, private words, data files and a personal email address. The same secret scan runs on GitHub, because local hooks can be skipped.
- **Demo.** It runs only on a local machine, entirely in the browser, on invented data.

### SECURITY.md

The repository gets a `SECURITY.md` that states the rules every change must follow, based on the [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/).

- **Database:** only the server can reach it, with a token that never goes to the browser. Every query is parameterised, and session tokens are stored only as hashes.
- **Front end:** a strict content security policy, no raw HTML from data, no tokens in browser storage, and a check that every change request comes from the app itself.
- **Dependencies:** a lockfile, exact versions and an audit on every pull request.
- **Errors and logs:** a failed check refuses the request, and amounts, names and tokens are never logged.

Each rule is marked as planned until code and a test exist for it. A rule that no test can check is marked “By hand”.

## After stage 1

1. **Text input.** You type “vacation in July, 3,000 from savings”, an open model fills in the planned item, and you confirm before it is saved.
2. **Questions.** You ask “how much will I have in December if I skip the vacation?”. The model picks which calculation to run, and the forecast engine produces the number, so the model never does the arithmetic.
3. **iOS.** Only if the home-screen web app turns out not to be enough. A native app can reuse the same server and forecast code.

RAG is probably unnecessary for the first two. It helps search large amounts of text, while your data is a few small tables that the model can query through functions. It would make sense if you later add notes or documents.

The model can run on your own machine, which is private but works only while that machine is on. A hosted open model is always available, but your questions and the data needed to answer them go to that provider. The model itself is best picked when this stage starts.

## Choices so far

- **Decided by you:** Vercel with Turso, on your own domain. EUR, PLN and USD, with EUR as the main currency and approximate weekly rates. The five chart ranges.
- **My picks, easy to change:** Mantine for the UI.
- **My assumption:** the repository stays private until step 7, then becomes public under the MIT licence.
