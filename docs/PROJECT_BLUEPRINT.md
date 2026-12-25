# Vaultoryn: Project Blueprint

> Your financial world, in one vault.

Status: **Revision 2** (26 December 2026). **Phase 0 is complete**; see the [README](../README.md) to run it.

Built differently from section 5 in Phase 0: TypeScript 6.0 (lint tools do not support 7 yet), PostgreSQL 18 runs from the project itself because Docker needs extra permissions on this machine, and interface components are hand-written (shadcn/ui can be added when dialogs are needed).

Contents: [1 Product](#1-product-overview) · [2 Core features](#2-core-features) · [3 Advanced features](#3-advanced-features) · [4 Structure](#4-application-structure) · [5 Stack](#5-technology-stack) · [6 Database](#6-database-design) · [7 UI and brand](#7-uiux-and-branding) · [8 Roadmap](#8-development-roadmap) · [9 Decisions](#9-decisions)

---

## 1. Product overview

### Purpose
One trustworthy place that answers four questions:

1. **What do I have?** (balances, net worth)
2. **Where did it go?** (spending by category and time)
3. **What is coming?** (bills, recurring income, cash flow)
4. **Am I on track?** (budgets, goals)

### Target users

| User | Need |
|---|---|
| Salaried professional (primary) | Several accounts, monthly budget, bills, savings |
| Freelancer | Irregular income, several currencies, cash-flow visibility |
| Cash and mobile-wallet user | Fast manual entry, because there is no bank feed |
| Household (later) | A shared view with separate logins |

Vaultoryn is **multi-user from the first release**: anyone can register (once public access opens) and gets a private workspace. Bangladesh and BDT are the defaults; other countries and currencies are fully supported.

### Problems to solve

| Problem | Answer |
|---|---|
| Money is scattered across bank, cash, wallets and cards | Multiple accounts, one net worth |
| Manual tracking is tedious, so people quit | Quick add, recurring rules, import, auto-categorisation |
| Trackers report the past only | Safe-to-spend and cash-flow forecast |
| Transfers and card payments get counted as spending | A ledger model that keeps them separate |
| Numbers drift from reality | Reconciliation against real balances |

### Product principles
- **Correct before clever.** A wrong balance destroys trust.
- **Entry in under 10 seconds.**
- **Your data is yours.** Full export and full deletion.
- **Explainable insights.** Every number can be traced to transactions.

### Non-goals for now
Automatic bank sync, moving real money, live investment prices, tax filing, native mobile apps.

---

## 2. Core features

Priority: **M** = MVP, **E** = essential, soon after MVP, **A** = advanced.

| Module | Functionality | Priority |
|---|---|---|
| Authentication | Sign up, sign in, sign out, sessions | M |
| Authentication | Email verification, password reset | M |
| Preferences | Base currency (default BDT), locale, number format, timezone; set at onboarding, editable in settings | M |
| Currencies | Accounts in different currencies, cross-currency transfers, converted totals | M |
| Privacy | Delete my account and all data | M |
| Accounts | Cash, bank, mobile wallet, credit card, savings, loan, investment; opening balance; archive | M |
| Transactions | Income, expense, transfer; edit, delete with undo; payee, notes | M |
| Transactions | Search, filter, sort, pagination, bulk recategorise | M |
| Transactions | Split across categories, tags | E |
| Categories | Two levels, icon and colour, archive; defaults provided, all editable and deletable | M |
| Dashboard | Balances, month income and expense, budget status, recent activity, charts | M |
| Budgets | Monthly limit per category, progress, copy last month | M |
| Budgets | Rollover of unused amounts | E |
| Reports | Spending by category, income vs expense | M |
| Export | CSV of transactions | M |
| Recurring | Rules, upcoming list, confirm / skip / auto-post | E |
| Savings goals | Target, date, contributions, required monthly amount | E |
| Net worth | Assets minus liabilities | M (current), E (history) |
| Reconciliation | Compare with real statement balance, record adjustment | E |
| Import | CSV and Excel with column mapping, preview, duplicate detection, undo | A (future) |

**Rules that keep the numbers right**
- A transfer is never income or expense.
- Paying a credit card bill is a transfer. The purchase was the expense.
- A loan repayment is a transfer (principal) plus an expense (interest).
- Opening balances and adjustments change balances but not income or expense reports.
- A refund is a negative expense in its category, not income.

---

## 3. Advanced features

| Feature | Notes | Phase |
|---|---|---|
| Recurring bill reminders, budget alerts | In-app first, email second. Thresholds at 80% and 100%. Each alert fires once per period. | 3 |
| Auto-categorisation rules | "Payee contains X, set category Y". Learns from past choices. | 3 |
| Spending trends | Month over month, 3 and 6 month averages, top movers | 4 |
| CSV and Excel import | Column mapping, preview, undo | 5 |
| Manual exchange-rate override | For bank or cash rates that differ from the published rate | 3 |
| Attachments (receipts) | Object storage, not the database | 5 |
| Full backup (JSON) and restore | Complements CSV | 5 |
| Two-factor authentication, passkeys | | 5 |
| Shared vaults | Owner, editor, viewer | 5+ |
| PWA with offline quick-add | Offline sync is hard; install-only first | 5+ |
| AI assistant and receipt OCR | Optional and opt-in, because it sends financial data to a third party | 5+ |

### What makes Vaultoryn stand out

1. **Safe to spend.** Liquid balances, minus card dues, minus bills due before the next income, minus planned goal contributions. The card shows each term.
2. **Cash-flow forecast.** 30 to 90 day projected balance from recurring rules, with low-balance warnings.
3. **Quick add.** A `N` shortcut and command palette; remembers the last account and suggests the category from the payee.
4. **Month in review.** A short summary: saved how much, what changed, which budgets broke.
5. **Privacy mode.** One click blurs every amount.
6. **Subscription radar.** Detects repeating charges and price increases.
7. **Lending and borrowing tracker.** Money owed to or by a person, with partial repayments.

### Smart insights approach
Start with plain rules and SQL, no machine learning. Examples: "Dining is 32% above your 3-month average", "Internet bill rose since last month", "At this pace Groceries runs out on the 22nd". Require a minimum amount of history before showing a comparison.

---

## 4. Application structure

### Navigation
Desktop: collapsible left sidebar plus top bar. Mobile: bottom tabs with a central add button.

```
/                         Landing
/sign-in  /sign-up  /forgot-password
/onboarding               Base currency and format, first account, categories
/privacy  /terms
/dashboard
/transactions             List, filters, detail drawer
/transactions/import      (future)
/accounts                 /accounts/[id]
/budgets
/goals                    /goals/[id]
/recurring                Rules and upcoming
/reports                  Cash flow, categories, trends, net worth
/settings                 Profile, currency and format, categories, rules, data, security
```

Mobile tabs: Home, Transactions, **Add**, Budgets, More.

### Dashboard layout (desktop)

```
+----------------------------------------------------------------+
| Month selector                  Search   Privacy   Alerts  Me  |
+----------------+----------------+---------------+--------------+
| Net worth      | Safe to spend* | Income        | Expenses     |
+----------------+----------------+---------------+--------------+
| Cash flow, last 6 months        | Spending by category         |
+---------------------------------+------------------------------+
| Budget progress                 | Upcoming bills*              |
+---------------------------------+------------------------------+
| Recent transactions             | Accounts                     |
|                                 | Goals*                       |
+---------------------------------+------------------------------+
  * arrives after MVP
```

On mobile it becomes one column, in that order. A new user sees a setup checklist instead of empty charts.

### Architecture: modular monolith
One deployable application with clear internal boundaries. No microservices.

```mermaid
flowchart TD
  UI[React UI] --> SA[Server Actions and Server Components]
  EXT[Cron, import, export, future mobile] --> RH[Route Handlers]
  SA --> SVC[Domain services: authorisation, rules, DB transactions]
  RH --> SVC
  SVC --> REPO[Queries, Drizzle]
  REPO --> DB[(PostgreSQL)]
```

```
src/
  app/                    Routes and layouts only (thin)
  modules/
    accounts/             schema, service, queries, validation, components
    transactions/
    categories/
    budgets/
    goals/
    recurring/
    reports/
    currencies/             currency list, rates, conversion
    preferences/
    import-export/
    notifications/
  components/ui/          Design system
  lib/                    money, dates, auth, db, errors, logging
```

Rules: UI never queries the database directly; services never import React or Next.js; modules talk to each other through services. This lets a REST API or mobile client be added without rewriting business logic.

### Key user flows
1. **First run:** sign up, verify email, confirm base currency (BDT preselected) and number format, add accounts with opening balances, review the default categories, add first transaction.
2. **Daily:** open quick add, amount, category (suggested), save.
3. **Transfer:** pick from and to accounts, amount, optional fee (saved as a linked expense).
4. **Monthly:** review last month, copy and adjust budgets, reconcile accounts.
5. **Recurring:** rule creates a pending item on its due date, user confirms or skips.
6. **Foreign spending:** pay USD 20 from a BDT card, enter the BDT amount charged, keep USD 20 as the original.
7. **Import (future):** upload, map columns, preview with duplicates flagged, commit, undo if wrong.

---

## 5. Technology stack

One language (TypeScript) end to end.

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router) + React | Full stack in one project, server rendering |
| Language | TypeScript, strict | Safety around money and data |
| Database | PostgreSQL | Transactions, constraints, strong aggregation |
| ORM | Drizzle ORM | Close to SQL, good for reporting queries |
| Auth | Better Auth | Self-hosted sessions in your own database; 2FA and passkeys available |
| Validation | Zod | One schema for form and server |
| Styling | Tailwind CSS + shadcn/ui | Accessible components you own and can restyle |
| Forms | React Hook Form | |
| Tables | TanStack Table | Transaction list |
| Charts | Recharts (through shadcn charts) | Covers line, bar, donut; themable |
| URL state | nuqs | Filters and month survive refresh and can be bookmarked |
| Client data | Server Components first; TanStack Query only where interaction needs it | Less client state |
| Global state | None at first; Zustand if a real need appears | |
| Dates, CSV, icons | date-fns, Papa Parse, Lucide | |
| Email | Resend or SMTP, from a domain you own | Verification, reset, alerts |
| Currency formatting | Built-in `Intl.NumberFormat` | No library needed |
| Exchange rates | Daily fetch and store; see section 6 | |
| Testing | Vitest, Playwright | Unit, integration on real Postgres, end to end |
| Tooling | pnpm, ESLint, Prettier, GitHub Actions, Docker Compose | |

**Versions.** On npm today: Next.js 16.5, React 19.3, TypeScript 7.1, Drizzle 0.45, Better Auth 1.7, Tailwind 4.3, Zod 4.6, Recharts 3.11. Pin exact versions at setup. Two cautions: check that the lint and build tools support TypeScript 7 (otherwise stay on 6.x), and Drizzle is still below 1.0, so upgrade it deliberately. Prisma is a reasonable alternative if you prefer its schema language.

**Alternative considered.** A separate NestJS or Hono API plus a React SPA. It is cleaner if a mobile app is certain and near, but doubles the setup for a solo project. The service layer keeps that option open.

### API architecture
- **Server Actions** for mutations from the web UI. Treat each as a public endpoint: authenticate, authorise, validate.
- **Server Components** for reads.
- **Route Handlers** for auth, file import and export, and scheduled jobs (protected by a secret).
- A typed result and error format shared by all services.
- A versioned REST API (`/api/v1`) only when a second client exists.

### Security
- Tenant isolation in three layers (see [Multi-tenancy](#multi-tenancy-and-data-isolation)).
- Email verification, breached or weak password rejection, sign-out of all sessions.
- HTTP-only, secure, same-site cookies; rate limiting on auth and import.
- Content Security Policy and standard security headers.
- Upload size and row limits; neutralise CSV formula injection on export.
- No amounts, payees or tokens in logs or error tracking.
- Secrets in environment variables, validated at start-up.
- Automated backups, **with a tested restore**.

### Performance targets
Dashboard under 2 s on a normal mobile connection; transaction save under 500 ms; smooth with 50,000 transactions. Use server-side pagination, indexed queries and aggregation in SQL. No cache layer or Redis until measurements call for it.

### Hosting
Local development: Postgres in Docker. Production: with other people's financial data involved, the recommendation is managed hosting (for example Vercel plus a managed Postgres with point-in-time recovery), so patching and backups are not all on you. A VPS remains possible; the app stays portable. You will also need a domain for the site and its email.

---

## 6. Database design

### Three decisions that are hard to change later

**1. Money is stored as integers in minor units** (`bigint`), with a currency code. Never floating point. The number of decimals depends on the currency. Exchange rates use `numeric`.

**2. A transaction has entries and splits.**
- `transactions`: the event (type, date, payee, notes).
- `entries`: what happened to **accounts** (signed amount).
- `splits`: what it was **for** (category, signed amount).

| Event | Entries | Splits |
|---|---|---|
| Expense 500 from cash | cash −500 | Food −500 |
| Salary | bank +50,000 | Salary +50,000 |
| Transfer | bank −2,000, wallet +2,000 | none |
| Supermarket, mixed | card −900 | Food −600, Home −300 |

Balance = sum of entries. Spending = sum of expense splits. This gets most of the safety of double-entry accounting without its complexity.

**3. Everything belongs to a vault, not directly to a user.** At MVP each user has one vault. Shared households later need no data migration.

### Multi-tenancy and data isolation
One shared database and schema; every domain row carries `vault_id`.

| Layer | Protection |
|---|---|
| Application | The vault is taken from the session, never from the request. All queries go through services that require it. |
| Constraints | Composite foreign keys stop a row referring to another vault's account or category. |
| Database | PostgreSQL row-level security (forced), with the app connecting as a role that cannot bypass it. The current vault is set inside each database transaction. |

Automated tests try to read and change a second user's data through every service. Scheduled jobs process one vault at a time under the same rules.

**What "private" means here:** users cannot see each other's data, and there is no admin screen showing it. Whoever operates the server and database can still technically access it. Say so in the privacy policy. End-to-end encryption would prevent that, but would also prevent server-side reports, so it is not planned.

### Currencies and conversion
- **Supported:** BDT, INR, LKR, USD, GBP, THB, NPR, EUR, plus others such as AED, SAR, MYR, SGD, AUD, CAD, JPY, CNY and KWD. A code table records each currency's decimals (JPY 0, KWD 3, most 2).
- **Each account has one currency**, fixed once it has transactions.
- **Originals are never overwritten.** Entries hold the amount in the account's currency. If the purchase was in another currency, the original amount and currency are stored beside it. Converted values are calculated for display only.
- **Cross-currency transfer:** enter both the amount sent and the amount received, so the real rate is preserved. Fees are a linked expense.
- **Which rate:** income and spending use the rate on the transaction date; balances and net worth use the latest rate.
- **Changing base currency** rewrites no transactions. Budgets and goals keep their own currency and are shown converted until you edit them.
- **Missing or old rate:** show the rate date, and mark a total as incomplete instead of silently treating the amount as zero or 1:1.

**Rate source.** Frankfurter (European Central Bank data) lacks BDT, LKR and NPR. [ExchangeRate-API's open endpoint](https://www.exchangerate-api.com/docs/free) and [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) both returned all eight of your listed currencies when tested on 26 December 2026. Recommendation: put rates behind a small provider interface, store them daily in `exchange_rates`, and use one of these with the other as fallback. Check the terms (attribution, commercial use) before public launch. Published rates are reference rates, not what a bank charges, so users can override them.

### Number formatting
| Preference | Example |
|---|---|
| South Asian (default for BDT) | ৳1,25,000.00 |
| International | ৳125,000.00 |

Use `Intl.NumberFormat` with the locale `en-IN` and `currencyDisplay: "narrowSymbol"` for South Asian grouping. Note that `en-BD` gives international grouping, and `narrowSymbol` can show ambiguous symbols (several currencies use `$` or `Rs`), so show the currency code wherever currencies are mixed. A space after ৳, as in your example, is a small custom step in the money formatter. Amounts typed by users must accept either grouping.

### Entity relationships

```mermaid
erDiagram
  users ||--o{ vault_members : has
  vaults ||--o{ vault_members : has
  vaults ||--o{ accounts : owns
  vaults ||--o{ categories : owns
  vaults ||--o{ transactions : owns
  transactions ||--|{ entries : moves
  accounts ||--o{ entries : receives
  transactions ||--o{ splits : classified_by
  categories ||--o{ splits : groups
  categories ||--o{ categories : parent_of
  categories ||--o{ budgets : limits
  vaults ||--o{ goals : owns
  goals ||--o{ goal_contributions : receives
  vaults ||--o{ recurring_rules : owns
  recurring_rules ||--o{ recurring_occurrences : schedules
  recurring_occurrences |o--o| transactions : posts
```

### Initial schema

All domain tables have `id` (UUIDv7), `vault_id`, `created_at`, `updated_at` unless noted.

| Table | Main columns | When |
|---|---|---|
| `users`, `sessions`, `auth_accounts`, `verifications` | Managed by Better Auth | M |
| `vaults` | name, base_currency (default BDT), timezone (default Asia/Dhaka), week_start, month_start_day | M |
| `user_preferences` | user_id, locale, number_format, theme (no `vault_id`) | M |
| `currencies` (global) | code, name, symbol, decimals | M |
| `vault_members` | vault_id, user_id, role | M |
| `accounts` | name, type, currency, include_in_net_worth, archived_at | M |
| `categories` | parent_id, name, kind (income/expense), icon, color, archived_at | M |
| `transactions` | type (income/expense/transfer/opening/adjustment), date, payee, notes, group_id, idempotency_key, deleted_at | M |
| `entries` | transaction_id, account_id, amount_minor, currency, original_amount_minor, original_currency (both optional), cleared_at | M |
| `splits` | transaction_id, category_id, amount_minor, note | M |
| `budgets` | category_id, period_start, amount_minor, currency, rollover | M |
| `tags`, `transaction_tags` | | E |
| `recurring_rules` | template (JSON, validated by Zod), frequency, interval, anchor_date, end_date, auto_post | E |
| `recurring_occurrences` | rule_id, due_date, status, transaction_id | E |
| `goals` | name, target_minor, currency, target_date, account_id (optional), status | E |
| `goal_contributions` | goal_id, amount_minor, date, transaction_id (optional) | E |
| `import_batches` | filename, mapping, status; transactions gain `import_batch_id` | A |
| `category_rules` | match, category_id, priority | E |
| `notifications` | type, payload, dedupe_key, read_at | E |
| `exchange_rates` (global) | date, base, quote, rate, source | M |
| `rate_overrides` | date, base, quote, rate | E |
| `attachments` | transaction_id, storage_key, mime, size | A |
| `audit_log` | actor, action, entity, diff | A |

### Constraints and indexes
- Composite foreign keys such as `entries(account_id, vault_id) → accounts(id, vault_id)`.
- Unique: `(vault_id, idempotency_key)`, `(rule_id, due_date)`, `(vault_id, category_id, period_start)`.
- Index: transactions `(vault_id, date desc, id)`; entries `(account_id)`; splits `(category_id)`.
- The service writes a transaction, its entries and its splits in one database transaction, and checks that splits add up to the entry for income and expense.
- Accounts and categories with history are archived, never deleted. Transactions are soft-deleted to allow undo.
- Balances are calculated, not stored. Add a cached snapshot table only if measurements require it.

---

## 7. UI/UX and branding

### Direction
"A calm vault": precise, quiet, confident. Generous spacing, clear hierarchy, numbers as the hero. Light and dark themes from the start.

### Proposed palette

| Token | Light | Dark | Use |
|---|---|---|---|
| Background | `#F7F8FB` | `#0B1020` | Page |
| Surface | `#FFFFFF` | `#131A2E` | Cards |
| Text | `#111827` | `#E8ECF5` | Body |
| Muted text | `#5B6475` | `#9AA4BA` | Labels |
| Primary (vault indigo) | `#4F46E5` | `#818CF8` | Actions, focus |
| Accent (brass) | `#B7862F` | `#D9AE5F` | Brand details only, never body text |
| Income | `#047857` | `#34D399` | Positive |
| Expense | `#C2303A` | `#F87171` | Negative |
| Warning | `#B45309` | `#FBBF24` | Budget near limit |

All text colours above reach WCAG AA (4.5:1) on both background and surface, except the light accent (about 3:1), which is why it is for decoration only. Colour never carries meaning alone: pair it with a sign, icon or label. Chart colours get their own colour-blind-safe set.

### Typography
Inter for interface text with **tabular figures** for all amounts; a display face such as Sora for headings and the wordmark. Add a Bengali fallback (such as Noto Sans Bengali) and check that ৳ renders and aligns well. The interface is English first.

### Design system
4 px spacing grid; radius 8 px (controls) and 12 px (cards); soft borders over heavy shadows; one primary button per view. Core components: MoneyText, AmountInput, StatCard, ProgressBar, TransactionRow, CategoryBadge, DateRangePicker, EmptyState, Skeleton, ConfirmDialog, Toast.

### Responsive behaviour
Mobile first. Under 768 px: bottom tabs, tables become lists, dialogs become bottom sheets. 768 to 1199 px: icon sidebar, two columns. 1200 px and up: full sidebar, grid.

### Making it feel premium
- Instant feedback: optimistic updates with undo, skeletons instead of spinners.
- Keyboard shortcuts and a command palette.
- Short, subtle motion that respects reduced-motion settings.
- Thoughtful empty states that teach the next step.
- Consistent locale-aware number and date formatting.
- Keyboard and screen-reader support throughout.

---

## 8. Development roadmap

Each phase ends with something usable and tested.

| Phase | Delivers | Done when |
|---|---|---|
| **0. Foundation** | Project setup, Postgres in Docker, CI, design tokens, app shell, sign-up, verification, reset, vaults, row-level security, money and currency formatting | Two users can register and are isolated in tests; BDT formats correctly |
| **1. Ledger core** | Accounts, categories, income, expense, transfer (including cross-currency), transaction list | You can record daily money; balances match hand-calculated cases |
| **2. MVP** | Exchange rates and converted totals, dashboard, monthly budgets, two reports, CSV export, preferences, mobile polish, deployment, backups | Release 1 below |
| **3. Automation** | Recurring, goals, splits and tags, reconciliation, category rules, alerts, rate overrides | Monthly upkeep takes minutes |
| **4. Insight** | Trends, net worth history, safe-to-spend, forecast, month in review | The app answers "what is coming?" |
| **5. Trust and reach** | 2FA, passkeys, CSV and Excel import, attachments, full backup, PWA, sharing, optional AI | Chosen by real need |

**MVP = phases 0 to 2.**

### Two releases
1. **Private release** (end of phase 2): deployed, registration closed, you and a few invited people use it with real money.
2. **Public release** (after a full month of that, so February 2027 at the earliest): open registration once these are done:
   - Privacy policy and terms, account deletion, data export
   - Rate limiting and bot protection on sign-up and reset
   - Backup restore tested; error monitoring and uptime checks
   - A security review focused on tenant isolation
   - Legal check of the data protection rules that apply to your users

### Starting in January 2027
- Phases 0 and 1 are the path to daily use, so they come first and in that order.
- **A late start loses nothing.** On 1 January, note the balance of every account, wallet and cash pocket, and keep your spending noted or receipts saved. Enter those as opening balances dated 1 January and backdate the transactions.
- Until the app is deployed with backups, treat what is in it as test data or export it regularly.

### Order of work
Data model, then services with tests, then UI. Within each feature, build one complete path (form to database to screen) before adding options.

### Testing priorities
1. Money arithmetic, conversion, formatting, balances, budget and recurrence calculations (unit).
2. Services against a real Postgres, including cross-vault access attempts with row-level security on (integration).
3. Sign up, add transaction, transfer, budget, export (end to end).

### Technical challenges

| Challenge | Mitigation |
|---|---|
| Rounding and currency precision | Integer minor units, one money module, explicit remainder rules |
| `bigint` crossing the server and client boundary | Serialise as strings; convert in one place |
| Dates shifting across time zones | Store transaction date as `DATE`; derive "today" from vault timezone |
| Recurrence at month end (31st, February) | Calculate from the anchor date, not the previous occurrence |
| Jobs running twice or being missed | Unique `(rule_id, due_date)`; catch up on every run |
| Duplicate imports | Fingerprint and flag, let the user decide; undo by batch |
| Messy CSV formats | Column mapping with preview and saved presets |
| Multi-currency reporting | Rules in section 6; test totals against hand-calculated cases |
| Rate provider outage or change | Stored history, fallback provider, visible rate date |
| Row-level security with connection pooling | Set the vault per database transaction, never per connection; test it |
| Data leaks between users | Three isolation layers and tests; no shared caching of user data |
| Scope creep | Phase gates and the MVP line |

---

## 9. Decisions

| Topic | Decision |
|---|---|
| Base currency | BDT by default, each user can change it |
| Multi-currency | In the MVP, with original amounts preserved |
| Users | Multi-user, private workspaces, isolation from day one |
| Historical data | None. CSV and Excel import is a future feature |
| First use | January 2027 |

### Assumptions to confirm
| Question | Assumed until you say otherwise |
|---|---|
| Hosting | Managed hosting, confirmed during phase 2 |
| Interface language | English, with strings easy to translate (Bangla later) |
| Sign-in methods | Email and password; Google sign-in optional |
| Palette and dark mode | As in section 7 |
