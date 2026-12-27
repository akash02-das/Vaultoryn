# Vaultoryn: Development Plan

Status: **Approved** (26 December 2026). Phase 0 is complete. Phases 1 and 2 are released. Phase 3 is in progress: income and expenses (3.1, API and screens) are built and awaiting review; a design refresh of everything up to 3.1 is built and awaiting review; transfers (3.2, API and screens) are built and awaiting review; the transaction list (3.3, API and screens) is built. Phase 3 is complete and awaiting review before release. Edit, delete and restore were built with it, ahead of 3.3. Phase 4 (rates, manual rates, converted totals, changing the base currency; API and screens) is built and awaiting review before release. Phase 5 (budgets, rollover, copying, month start day; API and screens) is built and awaiting review before release. Phase 6 (date-range reports, savings rate, privacy mode; API and screens) is built and awaiting review before release. This replaces the roadmap in section 8 of [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md).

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

*Revised 27 December 2026; awaiting approval.* Vaultoryn is a free, open-source app that anyone may sign up to. There is no invite-only stage, so the protections a public app needs are built before it goes online. Nothing is deployed in this phase.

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
| 7.8 Deployment preparation | Database setup that works on Neon; encrypted backup and restore scripts; error reporting with personal and financial data removed; deployment guide |

**Expected outcome:** the app is ready to deploy, and you have reviewed what will protect it.

## Phase 8: Public launch

**Objective:** put it online at no monthly cost and open it to everyone.

### Hosting (free plans, checked 27 December 2026)

| Need | Choice | Limits that matter |
|---|---|---|
| App | Vercel Hobby, Singapore region, a free `*.vercel.app` address | Personal or non-commercial use only. 1,000,000 function calls, 4 CPU-hours and 100 GB of transfer a month; the project can be paused if they are exceeded. Logs kept 1 hour. |
| Database | Neon Free, PostgreSQL 18, Singapore | 1 GB storage, 100 compute-hours and 5 GB of transfer a month; sleeps after 5 minutes idle; restores only the last 6 hours |
| Email | A Gmail account made for Vaultoryn, over SMTP with an app password | About 500 a day; sent from a `gmail.com` address; may land in spam; Google may restrict the account |
| Bot protection | Cloudflare Turnstile | Free |
| Error reports | Sentry Developer | 5,000 errors a month, kept 30 days |
| Backups | Nightly encrypted dump by GitHub Actions in a separate private repository | Uses the private repository's free minutes and storage |

**Rejected:** Render (its free database expires after 30 days and SMTP is blocked); Supabase (free projects pause after a week idle); Resend without a domain (it requires one).

### Order
1. You create the accounts and enter every secret yourself.
2. Deploy to a preview address with a separate database branch.
3. Check there: registration and real email, isolation between two accounts, limits, export, deletion, exchange rates.
4. Restore a backup into an empty database and compare it.
5. Go or no-go review with you, then launch with sign-up open.
6. Watch usage against the limits for the first month.

### Not opened until
- A backup has been restored successfully.
- The database role the app uses cannot bypass row-level security, checked on the live database.
- Privacy policy and terms are published, and you have checked which data protection rules apply to your users.
- Email, bot protection and rate limits work on the live site.

**Expected outcome:** anyone can visit, sign up and manage their own finances.

## Phase 9: Recurring transactions

**Objective:** stop re-entering predictable items.

**Features:** daily to yearly rules, month-end handling, upcoming list, confirm, skip or post automatically, scheduled job that is safe to run twice.

**Expected outcome:** bills and salary appear when due.

## Phase 10: Savings goals

**Objective:** save towards targets.

**Features:** target and date, contributions, optional linked account, required monthly amount, progress, multiple currencies.

**Expected outcome:** you know how much to set aside each month.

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

Daily recording arrives at the end of Phase 3, which may be after 1 January. Note your balances on 1 January and keep receipts; all of it can be entered later with the correct dates.
