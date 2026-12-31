import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  numeric,
} from "drizzle-orm/pg-core";
import { ACCOUNT_TYPES } from "../../modules/accounts/types";
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_KINDS } from "../../modules/categories/types";
import { FREQUENCIES } from "@/modules/recurring/schedule";
import { OCCURRENCE_STATUSES, RULE_TYPES } from "@/modules/recurring/validation";

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time("created_at").notNull().defaultNow();
const updatedAt = () =>
  time("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ---- Authentication (managed by Better Auth; no row-level security) ----

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: time("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---- Domain ----

export const currencies = pgTable("currencies", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull(),
  decimals: smallint("decimals").notNull(),
});

export const vaults = pgTable(
  "vaults",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    name: text("name").notNull(),
    baseCurrency: text("base_currency")
      .notNull()
      .default("BDT")
      .references(() => currencies.code),
    timezone: text("timezone").notNull().default("Asia/Dhaka"),
    weekStart: smallint("week_start").notNull().default(0),
    monthStartDay: smallint("month_start_day").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("vaults_week_start_check", sql`${t.weekStart} between 0 and 6`),
    check("vaults_month_start_day_check", sql`${t.monthStartDay} between 1 and 28`),
  ],
);

export const vaultMembers = pgTable(
  "vault_members",
  {
    vaultId: uuid("vault_id")
      .notNull()
      .references(() => vaults.id, { onDelete: "cascade" }),
    userId: userId(),
    role: text("role", { enum: ["owner", "editor", "viewer"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.vaultId, t.userId] }),
    // One owned vault per user; also stops a double-submitted onboarding creating two.
    uniqueIndex("vault_members_one_owned_idx")
      .on(t.userId)
      .where(sql`${t.role} = 'owner'`),
    check("vault_members_role_check", sql`${t.role} in ('owner', 'editor', 'viewer')`),
  ],
);

export const userPreferences = pgTable(
  "user_preferences",
  {
    userId: userId().primaryKey(),
    numberFormat: text("number_format", { enum: ["south_asian", "international"] })
      .notNull()
      .default("south_asian"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "user_preferences_format_check",
      sql`${t.numberFormat} in ('south_asian', 'international')`,
    ),
  ],
);

// ---- Ledger ----

const id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`);
const vaultId = () =>
  uuid("vault_id")
    .notNull()
    .references(() => vaults.id, { onDelete: "cascade" });

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    vaultId: vaultId(),
    name: text("name").notNull(),
    type: text("type", { enum: ACCOUNT_TYPES }).notNull(),
    currency: text("currency")
      .notNull()
      .references(() => currencies.code),
    includeInNetWorth: boolean("include_in_net_worth").notNull().default(true),
    archivedAt: time("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Target of the composite foreign key that keeps entries in the right vault and currency.
    unique("accounts_id_vault_currency_key").on(t.id, t.vaultId, t.currency),
    uniqueIndex("accounts_active_name_idx")
      .on(t.vaultId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    check(
      "accounts_type_check",
      sql`${t.type} in ('cash', 'bank', 'mobile_wallet', 'credit_card', 'savings', 'loan', 'investment')`,
    ),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    vaultId: vaultId(),
    type: text("type", {
      enum: ["income", "expense", "transfer", "opening", "adjustment"],
    }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    payee: text("payee"),
    notes: text("notes"),
    /** Set by the client so that a repeated submission is recorded once. */
    idempotencyKey: uuid("idempotency_key"),
    /** Deleted transactions are kept for undo and do not count towards balances. */
    deletedAt: time("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("transactions_id_vault_key").on(t.id, t.vaultId),
    index("transactions_vault_date_idx").on(t.vaultId, t.date, t.id),
    uniqueIndex("transactions_idempotency_idx").on(t.vaultId, t.idempotencyKey),
    check(
      "transactions_type_check",
      sql`${t.type} in ('income', 'expense', 'transfer', 'opening', 'adjustment')`,
    ),
  ],
);

/** What happened to an account. A balance is the sum of its entries. */
export const entries = pgTable(
  "entries",
  {
    id: id(),
    vaultId: vaultId(),
    transactionId: uuid("transaction_id").notNull(),
    accountId: uuid("account_id").notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: text("currency").notNull(),
    /**
     * `main` and `fee` entries are what a transaction's splits describe; `transfer` entries
     * only move money between accounts, so they never count as income or expense.
     */
    role: text("role", { enum: ["main", "transfer", "fee"] })
      .notNull()
      .default("main"),
    /** What was actually charged, when it differs from the account's currency. */
    originalAmountMinor: bigint("original_amount_minor", { mode: "bigint" }),
    originalCurrency: text("original_currency").references(() => currencies.code),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("entries_role_check", sql`${t.role} in ('main', 'transfer', 'fee')`),
    check(
      "entries_original_pair_check",
      sql`(${t.originalAmountMinor} is null) = (${t.originalCurrency} is null)`,
    ),
    foreignKey({
      name: "entries_transaction_fk",
      columns: [t.transactionId, t.vaultId],
      foreignColumns: [transactions.id, transactions.vaultId],
    }).onDelete("cascade"),
    // No cascade: an account with history cannot be deleted.
    foreignKey({
      name: "entries_account_fk",
      columns: [t.accountId, t.vaultId, t.currency],
      foreignColumns: [accounts.id, accounts.vaultId, accounts.currency],
    }),
    index("entries_account_idx").on(t.accountId),
    index("entries_transaction_idx").on(t.transactionId),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: id(),
    vaultId: vaultId(),
    parentId: uuid("parent_id"),
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull(),
    name: text("name").notNull(),
    icon: text("icon", { enum: CATEGORY_ICONS }).notNull().default("tag"),
    color: text("color", { enum: CATEGORY_COLORS }).notNull().default("gray"),
    position: integer("position").notNull(),
    archivedAt: time("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("categories_id_vault_kind_key").on(t.id, t.vaultId, t.kind),
    // A parent is always in the same vault and of the same kind.
    foreignKey({
      name: "categories_parent_fk",
      columns: [t.parentId, t.vaultId, t.kind],
      foreignColumns: [t.id, t.vaultId, t.kind],
    }),
    uniqueIndex("categories_active_name_idx")
      .on(
        t.vaultId,
        t.kind,
        sql`coalesce(${t.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        sql`lower(${t.name})`,
      )
      .where(sql`${t.archivedAt} is null`),
    check("categories_kind_check", sql`${t.kind} in ('income', 'expense')`),
    check("categories_not_own_parent_check", sql`${t.parentId} <> ${t.id}`),
  ],
);

/** What the money was for. A balance comes from entries, spending from splits. */
export const splits = pgTable(
  "splits",
  {
    id: id(),
    vaultId: vaultId(),
    transactionId: uuid("transaction_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "splits_transaction_fk",
      columns: [t.transactionId, t.vaultId],
      foreignColumns: [transactions.id, transactions.vaultId],
    }).onDelete("cascade"),
    // Same vault and same kind: an expense cannot use an income category.
    foreignKey({
      name: "splits_category_fk",
      columns: [t.categoryId, t.vaultId, t.kind],
      foreignColumns: [categories.id, categories.vaultId, categories.kind],
    }),
    index("splits_transaction_idx").on(t.transactionId),
    index("splits_category_idx").on(t.categoryId),
  ],
);

/** A spending limit for an expense category, its subcategories included, for one month. */
export const budgets = pgTable(
  "budgets",
  {
    id: id(),
    vaultId: vaultId(),
    categoryId: uuid("category_id").notNull(),
    /** Always "expense": part of the key below, so only those categories can be budgeted. */
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull().default("expense"),
    /** The first of the month the budget month is named after. */
    month: date("month", { mode: "string" }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: text("currency")
      .notNull()
      .references(() => currencies.code),
    /** Adds what was left of the previous month's budget. */
    rollover: boolean("rollover").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "budgets_category_fk",
      columns: [t.categoryId, t.vaultId, t.kind],
      foreignColumns: [categories.id, categories.vaultId, categories.kind],
    }).onDelete("cascade"),
    uniqueIndex("budgets_key").on(t.vaultId, t.categoryId, t.month),
    check("budgets_expense_check", sql`${t.kind} = 'expense'`),
    check("budgets_positive_check", sql`${t.amountMinor} > 0`),
    check("budgets_month_check", sql`extract(day from ${t.month}) = 1`),
  ],
);

/**
 * A bill, salary or transfer that repeats. The account, category and currency columns are real
 * keys, so a rule can never point outside its vault or at something that was deleted.
 */
export const recurringRules = pgTable(
  "recurring_rules",
  {
    id: id(),
    vaultId: vaultId(),
    name: text("name").notNull(),
    type: text("type", { enum: RULE_TYPES }).notNull(),
    accountId: uuid("account_id").notNull(),
    currency: text("currency").notNull(),
    /** Transfers only. */
    toAccountId: uuid("to_account_id"),
    toCurrency: text("to_currency"),
    /** The expense or income category, or the category of a transfer's fee. */
    categoryId: uuid("category_id"),
    categoryKind: text("category_kind", { enum: CATEGORY_KINDS }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    receivedMinor: bigint("received_minor", { mode: "bigint" }),
    feeMinor: bigint("fee_minor", { mode: "bigint" }),
    payee: text("payee"),
    notes: text("notes"),
    frequency: text("frequency", { enum: FREQUENCIES }).notNull(),
    interval: integer("interval").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }),
    autoPost: boolean("auto_post").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("recurring_rules_id_vault_key").on(t.id, t.vaultId),
    foreignKey({
      name: "recurring_rules_account_fk",
      columns: [t.accountId, t.vaultId, t.currency],
      foreignColumns: [accounts.id, accounts.vaultId, accounts.currency],
    }),
    foreignKey({
      name: "recurring_rules_to_account_fk",
      columns: [t.toAccountId, t.vaultId, t.toCurrency],
      foreignColumns: [accounts.id, accounts.vaultId, accounts.currency],
    }),
    foreignKey({
      name: "recurring_rules_category_fk",
      columns: [t.categoryId, t.vaultId, t.categoryKind],
      foreignColumns: [categories.id, categories.vaultId, categories.kind],
    }),
    index("recurring_rules_vault_idx").on(t.vaultId),
    check("recurring_rules_type_check", sql`${t.type} in ('expense', 'income', 'transfer')`),
    check(
      "recurring_rules_frequency_check",
      sql`${t.frequency} in ('daily', 'weekly', 'monthly', 'yearly')`,
    ),
    check("recurring_rules_interval_check", sql`${t.interval} between 1 and 100`),
    check(
      "recurring_rules_amounts_check",
      sql`${t.amountMinor} > 0 and coalesce(${t.receivedMinor}, 1) > 0 and coalesce(${t.feeMinor}, 1) > 0`,
    ),
    check("recurring_rules_end_check", sql`${t.endDate} >= ${t.startDate}`),
    check(
      "recurring_rules_shape_check",
      sql`(${t.type} = 'transfer') = (${t.toAccountId} is not null)
        and (${t.toAccountId} is null) = (${t.toCurrency} is null)
        and (${t.toAccountId} is null) = (${t.receivedMinor} is null)
        and (${t.categoryId} is null) = (${t.categoryKind} is null)
        and case when ${t.type} = 'transfer'
          then (${t.feeMinor} is null) = (${t.categoryId} is null)
            and coalesce(${t.categoryKind}, 'expense') = 'expense'
          else ${t.feeMinor} is null and coalesce(${t.categoryKind}, '') = ${t.type}
        end`,
    ),
  ],
);

/**
 * One due date of a rule, once it has arrived or been dealt with early. The unique key is what
 * makes it impossible to record the same bill twice.
 */
export const recurringOccurrences = pgTable(
  "recurring_occurrences",
  {
    id: id(),
    vaultId: vaultId(),
    ruleId: uuid("rule_id").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    status: text("status", { enum: OCCURRENCE_STATUSES }).notNull().default("pending"),
    /** To be recorded without asking. */
    auto: boolean("auto").notNull(),
    /** Why the last attempt to record it automatically failed. */
    problem: text("problem"),
    /** Its foreign key, which empties only this column, is written by hand in the migration. */
    transactionId: uuid("transaction_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "recurring_occurrences_rule_fk",
      columns: [t.ruleId, t.vaultId],
      foreignColumns: [recurringRules.id, recurringRules.vaultId],
    }).onDelete("cascade"),
    uniqueIndex("recurring_occurrences_due_idx").on(t.ruleId, t.dueDate),
    index("recurring_occurrences_transaction_idx").on(t.transactionId),
    check(
      "recurring_occurrences_status_check",
      sql`${t.status} in ('pending', 'posted', 'skipped')`,
    ),
  ],
);

/** Something being saved for. */
export const goals = pgTable(
  "goals",
  {
    id: id(),
    vaultId: vaultId(),
    name: text("name").notNull(),
    targetMinor: bigint("target_minor", { mode: "bigint" }).notNull(),
    currency: text("currency")
      .notNull()
      .references(() => currencies.code),
    targetDate: date("target_date", { mode: "string" }),
    /** When set, the account's balance is what has been saved. */
    accountId: uuid("account_id"),
    accountCurrency: text("account_currency"),
    notes: text("notes"),
    archivedAt: time("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("goals_id_vault_key").on(t.id, t.vaultId),
    foreignKey({
      name: "goals_account_fk",
      columns: [t.accountId, t.vaultId, t.accountCurrency],
      foreignColumns: [accounts.id, accounts.vaultId, accounts.currency],
    }),
    index("goals_vault_idx").on(t.vaultId),
    // One balance cannot be two goals' savings.
    uniqueIndex("goals_active_account_idx")
      .on(t.accountId)
      .where(sql`${t.archivedAt} is null`),
    check("goals_positive_check", sql`${t.targetMinor} > 0`),
    check("goals_account_check", sql`(${t.accountId} is null) = (${t.accountCurrency} is null)`),
  ],
);

/** Money set aside for a goal, or taken back, in the goal's currency. Not a ledger entry. */
export const goalContributions = pgTable(
  "goal_contributions",
  {
    id: id(),
    vaultId: vaultId(),
    goalId: uuid("goal_id").notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    notes: text("notes"),
    idempotencyKey: uuid("idempotency_key"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "goal_contributions_goal_fk",
      columns: [t.goalId, t.vaultId],
      foreignColumns: [goals.id, goals.vaultId],
    }).onDelete("cascade"),
    index("goal_contributions_goal_idx").on(t.goalId, t.date),
    uniqueIndex("goal_contributions_idempotency_idx").on(t.vaultId, t.idempotencyKey),
    check("goal_contributions_nonzero_check", sql`${t.amountMinor} <> 0`),
  ],
);

/**
 * Published daily rates, shared by every vault: how many units of a currency one US dollar
 * bought. Reference data, so no vault and no row-level security; only the downloader writes it.
 */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    currency: text("currency")
      .notNull()
      .references(() => currencies.code),
    date: date("date", { mode: "string" }).notNull(),
    perUsd: numeric("per_usd", { precision: 24, scale: 12 }).notNull(),
    source: text("source").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.currency, t.date] }),
    check("exchange_rates_positive_check", sql`${t.perUsd} > 0`),
  ],
);

/** A person's own rate, such as their bank's. One unit of `currency` costs `rate` of `quote`. */
export const rateOverrides = pgTable(
  "rate_overrides",
  {
    id: id(),
    vaultId: vaultId(),
    currency: text("currency")
      .notNull()
      .references(() => currencies.code),
    quote: text("quote")
      .notNull()
      .references(() => currencies.code),
    /** Applies from this date until a later one for the same pair. */
    date: date("date", { mode: "string" }).notNull(),
    rate: numeric("rate", { precision: 24, scale: 12 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("rate_overrides_key").on(t.vaultId, t.currency, t.quote, t.date),
    check("rate_overrides_positive_check", sql`${t.rate} > 0`),
    check("rate_overrides_pair_check", sql`${t.currency} <> ${t.quote}`),
  ],
);
