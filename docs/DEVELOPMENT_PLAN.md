# Vaultoryn: Development Plan

Status: **Approved** (26 December 2026; Phases 7 and 8 revised and approved 31 December 2026). Phases 0 to 6 are complete and released. This replaces the roadmap in section 8 of [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md).

**Order from here:** Phases 9 to 15, then 7 (ready for the public), then 8 (launch). The whole application is built before anything is deployed. Phase numbers are unchanged.

## How every phase runs

Only one phase is open at a time, and within it one feature at a time.

| Step | What happens |
|---|---|
| 1. Scope | I state what will be built, the choices involved and why |
| 2. Backend | Database migration and row-level security, business logic, validation, API endpoints, Swagger docs |
| 3. Backend tests | Unit, database and API tests, including invalid input and access to another user's data |
| 4. Backend review | I explain it; you try it in Swagger UI |
| 5. Frontend | Screens that use those endpoints |
| 6. Frontend tests | Playwright: full flows, errors, keyboard use, mobile, tablet and desktop, light and dark |
| 7. Phase review | What changed, how it works, how you can test it, what is still open |

### A phase is complete only when
- Lint, type check, build and all earlier tests still pass.
- Every endpoint appears in Swagger with its request, responses and errors.
- Known defects are fixed. Anything that could not be tested is listed, with the reason.
- The documentation is updated and you have approved the phase.

### API approach
- All features are exposed as REST endpoints under `/api/v1`. The web app uses the same business logic and, for changes, the same endpoints.
- Swagger UI is served at `/api/docs`. The OpenAPI document is generated from the same validation schemas the endpoints use, and a test fails if an endpoint is undocumented.
- Sign-up and sign-in endpoints are included. After signing in, "Try it out" uses your session.
- Requests that change data are accepted only from the app's own origin (protection against cross-site request forgery).
- Swagger UI is off in production unless switched on.

This changes the blueprint, which used Next.js Server Actions for changes and left a REST API for later.

---

## Interface conventions

- Components come from shadcn/ui (in `src/components/ui`); colours and radii are tokens in `src/app/globals.css`, never literal values in screens.
- Screens that list or total things fetch from `/api/v1` with TanStack Query. Changes go through `useApiMutation`, which refetches everything on screen.
- Charts use Recharts, always with a tooltip and a table of the same figures.
- Category choice, account choice and other lists use the browser's own select.

---

## Predefined data

A new vault starts with a default set of income and expense categories, which the user can change, archive or delete. Accounts, budgets, goals and the vault name are all created by the user. Other built-in data is limited to the list of supported currencies, with BDT preselected as the base currency.

## Phase overview

| # | Phase | Milestone |
|---|---|---|
| 0 | Foundation (mostly built) | |
| 1 | Accounts | |
| 2 | Categories | |
| 3 | Transactions and transfers | Daily recording works |
| 4 | Exchange rates and totals | |
| 5 | Budgets | |
| 6 | Dashboard and reports | |
| 7 | Ready for the public | **MVP**, built and checked, not yet online |
| 8 | Public launch | **Online with open sign-up** |
| 9 | Recurring transactions | |
| 10 | Savings goals | |
| 11 | Splits, tags, reconciliation, rules | |
| 12 | Alerts and notifications | |
| 13 | Insights and forecasting | |
| 14 | Stronger security, receipts, installable app | |
| 15 | Import, backup, sharing | |

---

## Phase 0: Foundation

**Objective:** a secure, tested base that every later feature builds on.

**Already built:** project setup, PostgreSQL, sign-up, email verification, sign-in, password reset, private vaults with row-level security, BDT and multi-currency formatting, app shell, light and dark themes. 37 unit and database tests and 2 browser tests pass.

**Remaining to close it under the new rules:**

| Item | Work |
|---|---|
| 0.1 API layer | Common request validation, error format, authentication and origin checks for `/api/v1` |
| 0.2 Swagger UI | OpenAPI generation, `/api/docs`, authentication endpoints included |
| 0.3 Vault and preferences API | Endpoints to read the current user, create the vault, read and change preferences; onboarding switches to them |
| 0.4 Test gaps | Sign-in attempt limits, "sign out on all devices", breached-password rejection, email delivery to a local mail server, invalid and expired links |
| 0.5 Frontend checks | Playwright in your browser; mobile, tablet and desktop; accessibility basics |

**Expected outcome:** you can register and set up a vault through both the app and Swagger UI.

**Stays open:** delivery through a real email provider (needs your provider account, Phase 7), the GitHub CI run (needs a GitHub repository) and Docker Compose (needs Docker access).

## Phase 1: Accounts

**Objective:** represent everywhere your money is.

**Features:** cash, bank, mobile wallet, credit card, savings, loan and investment accounts; one currency per account; opening balance and date; edit, archive, restore; balances; net worth for accounts in the base currency.

**Backend:** ledger tables (`accounts`, `transactions`, `entries`), since an opening balance is the first ledger record.

**Frontend:** account list grouped by type, account page, add and edit forms.

**Expected outcome:** your 1 January balances can be entered and are correct.

## Phase 2: Categories

**Objective:** describe what money is for.

**Features:** income and expense categories with one level of subcategories, icon and colour, rename, reorder, archive. A default set for new vaults, deletable.

**Expected outcome:** each user starts with a usable list and shapes it into their own.

## Phase 3: Transactions and transfers

**Objective:** record daily money movement accurately and quickly. The most important phase.

| Feature | Content |
|---|---|
| 3.1 Income and expense | Date, amount, account, category, payee, notes; refunds; foreign-currency purchases keep the original amount; safe against double submission |
| 3.2 Transfers | Between accounts, including different currencies (both amounts kept), optional fee, credit card payments |
| 3.3 Transaction list | Search, filters, sorting, pagination, edit, delete with undo, bulk category change, quick add |

**Expected outcome:** you can use Vaultoryn every day, and balances match hand calculations. Transfers never count as income or expense.

## Phase 4: Exchange rates and totals

**Objective:** one combined figure across currencies without altering original amounts.

**Features:** daily rate download with a fallback source, stored rate history, manual override, converted balances and net worth, visible rate date and "incomplete" warnings, changing base currency.

**Expected outcome:** correct consolidated totals in BDT or any chosen base currency.

## Phase 5: Budgets

**Objective:** plan and control monthly spending.

**Features:** monthly limit per category (subcategories included), spent and remaining, over-budget state, copy last month, optional rollover, custom month start day (for salary cycles).

**Expected outcome:** you can see at any moment whether you are on track.

## Phase 6: Dashboard and reports

**Objective:** understand your finances at a glance.

**Built early, with the design refresh:** net worth and its trend, month income and spending, spending by category, six months of income against spending, recent transactions and account summary. Budget progress came with Phase 5. Still to do: savings rate, date ranges, privacy mode.

**Features:** net worth, month income and expense, savings rate, spending by category, income against expense over six months, budget progress, recent transactions, account summary, date ranges, privacy mode.

**Expected outcome:** every figure traces back to its transactions.

## Phase 7: Ready for the public (MVP)

*Approved 31 December 2026. Built after Phase 15, so that it covers every feature.* Vaultoryn is a free, open-source app that anyone may sign up to. There is no invite-only stage, so the protections a public app needs are built before it goes online. Nothing is deployed in this phase.

**Objective:** everything a stranger's financial data needs, built and tested locally.

| Feature | Content |
|---|---|
| 7.1 CSV export | All your transactions, safe against spreadsheet formula injection |
| 7.2 Account deletion | Password confirmation; vault, data, sessions and login removed; tested that nothing remains and others are untouched |
| 7.3 Account settings | Export, deletion and password change on the settings page |
| 7.4 Abuse protection | Cloudflare Turnstile on sign-up, sign-in and password reset; rate limits on all endpoints; limits on emails per address and per day; a cooldown on "Update rates now"; per-vault size limits so one user cannot fill the database; removal of accounts never verified; a switch that closes sign-up in an emergency |
| 7.5 Security review | Isolation between users, sign-in and reset flows, stricter Content Security Policy, dependency audit, secrets in the repository history |
| 7.6 Public pages | Landing page, privacy policy, terms, licence, `SECURITY.md` for reporting problems |
| 7.7 Quality | Performance and storage measured with 50,000 transactions; accessibility review |
| 7.8 Deployment preparation | Database setup that works on Neon; encrypted backup and restore scripts, tested by a full restore; error reporting with personal and financial data removed; deployment guide |
| 7.9 Free-tier limits | A document saying, for each service, what happens at its limit, what users see, how you find out, and what to do |

**Expected outcome:** the app is ready to deploy, and you have reviewed what will protect it.

## Phase 8: Public launch

**Objective:** put it online at no monthly cost and open it to everyone.

### Hosting (free plans, checked 27 December 2026)

| Need | Choice | Limits that matter |
|---|---|---|
| App | Vercel Hobby, Singapore region, a free `*.vercel.app` address | Personal or non-commercial use only. 1,000,000 function calls, 4 CPU-hours and 100 GB of transfer a month; the project can be paused if they are exceeded. Logs kept 1 hour. |
| Database | Neon Free, PostgreSQL 18, Singapore | 1 GB storage, 100 compute-hours and 5 GB of transfer a month; sleeps after 5 minutes idle; restores only the last 6 hours |
| Email | Gmail for development and testing only. **For launch: not decided** | Before deploying, look for a reliable free option; if there is none, give the minimum cost and let the owner decide |
| Bot protection | Cloudflare Turnstile | Free |
| Error reports | Sentry Developer | 5,000 errors a month, kept 30 days |
| Backups | Nightly encrypted dump by GitHub Actions in a separate private repository | Uses the private repository's free minutes and storage |

**Rejected:** Render (its free database expires after 30 days and SMTP is blocked); Supabase (free projects pause after a week idle); Resend without a domain (it requires one).

### Decide before deploying
The email service for verification and password reset. No domain is being bought for now.

### Order
1. You create the accounts and enter every secret yourself.
2. Deploy to a preview address with a separate database branch.
3. Check there: registration and real email, isolation between two accounts, limits, export, deletion, exchange rates.
4. Restore a backup into an empty database and compare it.
5. Go or no-go review with you, then launch with sign-up open.
6. Watch usage against the limits for the first month.

### Not opened until
- Tests show that no user can reach another's data, including on the live site.
- Sign-up can be switched off, and that has been tried.
- A backup has been restored successfully.
- The database role the app uses cannot bypass row-level security, checked on the live database.
- Privacy policy and terms are published, and you have checked which data protection rules apply to your users.
- Email, bot protection and rate limits work on the live site.

**Expected outcome:** anyone can visit, sign up and manage their own finances.

## Keeping Phases 9 to 15 free

Checked for each phase before it starts:

| Phase | What could cost money or cause trouble |
|---|---|
| 9, 12 | Scheduled jobs: free hosting limits how often they run, so due items are also worked out when the app is opened |
| 12 | Email alerts share the small free sending allowance; in-app alerts are free |
| 14 | Receipt files need storage, and the free database is shared by everyone. A passkey works only on the web address it was made on, so changing domain later would break them |
| 15 | AI features are paid per use, so they stay out unless a free way exists; the phase is split before it starts |

## Phase 9: Recurring transactions

**Objective:** stop re-entering predictable items.

**Features:** daily to yearly rules, month-end handling, upcoming list, confirm, skip or post automatically, scheduled job that is safe to run twice.

**Expected outcome:** bills and salary appear when due.

**Progress:** backend and screens built (31 December 2026), screens waiting for review.

How it behaves:

- A rule is an expense, income or transfer that repeats every so many days, weeks, months or years.
- Dates are counted from the first one. A rule on the 31st falls on the last day of shorter months, then returns to the 31st.
- A due item waits to be confirmed or skipped, unless the rule records it automatically. Confirming can change the amount and date, and can be done up to 92 days early.
- Each due date of a rule is stored once, so it cannot be recorded twice.
- No background process is needed: due dates are worked out when recurring items are opened. `pnpm recurring:run` does the same for every vault, ready for a scheduled job at deployment.
- Switching a rule to automatic applies to later due dates. Items already waiting still need confirming.
- Transfers between currencies are never recorded automatically, because what arrives varies.
- An account or category used by a rule cannot be deleted, only archived.
- The dashboard shows what is waiting and due in the next two weeks. On a phone, that panel is the way to the Recurring page.
- Automatic items are recorded when the app is opened.

## Phase 10: Savings goals

**Objective:** save towards targets.

**Features:** target and date, contributions, optional linked account, required monthly amount, progress, multiple currencies.

**Expected outcome:** you know how much to set aside each month.

**Progress:** backend and screens built (31 December 2026), screens waiting for review.

How it behaves:

- A goal has a target amount in any currency, and optionally a date.
- With a linked account, the saved amount is that account's balance, converted at today's rate. Without one, you record contributions and withdrawals, which move no money.
- One account serves one goal at a time, and a card or loan cannot be linked.
- The monthly figure spreads what was still missing at the start of the budget month over the months left, so it holds still while you pay this month's share.
- Contributions cannot take the saved amount below zero.
- An account used by a goal cannot be deleted, only archived.
- The dashboard shows the open goals due soonest. On a phone, that panel is the way to the Goals page.

## Phase 11: Splits, tags, reconciliation, rules

**Objective:** more accuracy with less effort.

**Features:** split one payment across categories, tags, match balances against statements, automatic categorisation by payee.

**Expected outcome:** monthly upkeep takes minutes.

## Phase 12: Alerts and notifications

**Objective:** be told before there is a problem.

**Features:** budget at 80% and 100%, bills due, low balance, in-app and email, per-user settings, no duplicate alerts.

**Expected outcome:** timely, useful, non-repeating warnings.

## Phase 13: Insights and forecasting

**Objective:** look ahead, not only back.

**Features:** spending trends, unusual-spend notes, net worth history, safe to spend, 30 to 90 day cash-flow forecast, month in review, subscription detection.

**Expected outcome:** explainable answers to "what is coming?"

## Phase 14: Stronger security, receipts, installable app

**Features:** two-factor authentication, passkeys, device and session list, receipt attachments, installable web app.

**Expected outcome:** better protection and easier use on a phone.

## Phase 15: Import, backup, sharing

**Features:** CSV and Excel import with preview and undo, full backup and restore, shared household vaults with roles, lending and borrowing tracker, optional AI features (opt-in).

**Expected outcome:** chosen feature by feature according to real need. This phase is split before it starts.

---

## Timing for January

Nothing is deployed until Phase 8. Records made before then live only on the computer running the app, so back that database up, or note balances and keep receipts and enter them after launch with their real dates.
