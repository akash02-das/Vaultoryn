/**
 * Repeating bills, salaries and transfers.
 *
 * There is no background process to depend on: due dates that have arrived are written down
 * whenever recurring items are looked at or changed, and by `pnpm recurring:run`. Both can happen
 * any number of times, even at once, without recording anything twice.
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { recurringOccurrences, recurringRules, transactions } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { addDays } from "@/modules/reports/ranges";
import { invalid, today } from "@/modules/transactions/ledger";
import { recordTransaction, resolve as resolveTransaction } from "@/modules/transactions/service";
import { recordTransfer, resolve as resolveTransfer } from "@/modules/transactions/transfers";
import { dueDates, isDue } from "./schedule";
import { confirmSchema, MAX_AHEAD_DAYS, ruleSchema } from "./validation";

type Rule = typeof recurringRules.$inferSelect;
type Occurrence = typeof recurringOccurrences.$inferSelect;
type Input = z.output<typeof ruleSchema>;
type Overrides = Omit<z.output<typeof confirmSchema>, "dueDate">;

/** A new or moved start date may lie this far back, which bounds what has to be caught up. */
const MAX_BEHIND_DAYS = 366;
const HISTORY_LIMIT = 50;

const ruleNotFound = () =>
  new DomainError("not_found", "RULE_NOT_FOUND", "Recurring rule not found");
const alreadyHandled = () =>
  new DomainError("conflict", "OCCURRENCE_HANDLED", "This one was already recorded or skipped");
/** The per-vault lock below already orders requests, so this should not happen. */
const unexpected = () => new DomainError("conflict", "CONFLICT", "Try again");

type Context = { vaultId: string; today: string };

/** Runs `work` while no other request can change this vault's recurring items. */
function locked<T>(userId: string, work: (tx: Tx, context: Context) => Promise<T>) {
  return inVault(userId, unexpected, async (tx, { vaultId }) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`recurring:${vaultId}`}, 0))`,
    );
    return work(tx, { vaultId, today: await today(tx) });
  });
}

const decimal = (minor: bigint | null, currency: string | null) =>
  minor === null ? null : toDecimalString(minor, currency as CurrencyCode);

/** The money and accounts of a rule, as the API shows them. */
function template(rule: Rule) {
  const transfer = rule.type === "transfer";
  return {
    name: rule.name,
    type: rule.type,
    accountId: rule.accountId,
    toAccountId: rule.toAccountId,
    categoryId: transfer ? null : rule.categoryId,
    amount: decimal(rule.amountMinor, rule.currency)!,
    currency: rule.currency as CurrencyCode,
    receivedAmount: decimal(rule.receivedMinor, rule.toCurrency),
    receivedCurrency: rule.toCurrency as CurrencyCode | null,
    feeAmount: decimal(rule.feeMinor, rule.currency),
    feeCategoryId: transfer ? rule.categoryId : null,
    autoPost: rule.autoPost,
  };
}

// ---- Recording ----

/** Writes the ledger transaction for one due date, through the same checks as entering it. */
function post(tx: Tx, rule: Rule, dueDate: string, overrides: Overrides, context: Context) {
  const from = template(rule);
  const date = overrides.date ?? (dueDate < context.today ? dueDate : context.today);
  const amount = overrides.amount ?? from.amount;

  if (from.type === "transfer") {
    if (overrides.feeAmount !== undefined && from.feeAmount === null) {
      throw invalid("feeAmount", "This rule has no fee");
    }
    // Within one currency what arrives is what was sent, whatever that is this time.
    const sameCurrency = from.currency === from.receivedCurrency;
    return recordTransfer(tx, context.vaultId, {
      date,
      fromAccountId: from.accountId,
      toAccountId: from.toAccountId!,
      amount,
      receivedAmount: overrides.receivedAmount ?? (sameCurrency ? null : from.receivedAmount),
      feeAmount: overrides.feeAmount ?? from.feeAmount,
      feeCategoryId: from.feeCategoryId,
      notes: rule.notes,
    });
  }

  for (const field of ["receivedAmount", "feeAmount"] as const) {
    if (overrides[field] !== undefined) throw invalid(field, "Only for transfers");
  }
  return recordTransaction(tx, context.vaultId, {
    type: from.type,
    date,
    accountId: from.accountId,
    categoryId: from.categoryId!,
    amount,
    refund: false,
    originalAmount: null,
    originalCurrency: null,
    payee: rule.payee,
    notes: rule.notes,
  });
}

const setOccurrence = (tx: Tx, id: string, values: Partial<Occurrence>) =>
  tx
    .update(recurringOccurrences)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(recurringOccurrences.id, id));

/**
 * Writes down every due date that has arrived, then records those meant to be automatic. One
 * that cannot be recorded (its account was archived, say) stays pending with the reason, and is
 * tried again next time.
 */
async function catchUp(tx: Tx, context: Context) {
  const rules = await tx.select().from(recurringRules);
  let posted = 0;
  for (const rule of rules) {
    const due = dueDates(rule, rule.startDate, context.today);
    if (due.length > 0) {
      await tx
        .insert(recurringOccurrences)
        .values(
          due.map((dueDate) => ({
            vaultId: context.vaultId,
            ruleId: rule.id,
            dueDate,
            auto: rule.autoPost,
          })),
        )
        .onConflictDoNothing();
    }
    if (!rule.autoPost) continue;

    const waiting = await tx
      .select()
      .from(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.ruleId, rule.id),
          eq(recurringOccurrences.status, "pending"),
          eq(recurringOccurrences.auto, true),
        ),
      )
      .orderBy(asc(recurringOccurrences.dueDate));
    for (const occurrence of waiting) {
      try {
        // A savepoint, so that a failure leaves nothing half written.
        await tx.transaction(async (step) => {
          const transactionId = await post(step, rule, occurrence.dueDate, {}, context);
          await setOccurrence(step, occurrence.id, {
            status: "posted",
            transactionId,
            problem: null,
          });
        });
        posted += 1;
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        await setOccurrence(tx, occurrence.id, {
          problem: Object.values(error.fields ?? {})[0] ?? error.message,
        });
      }
    }
  }
  return posted;
}

// ---- Rules ----

/** Checks a rule exactly as if it were being recorded today, and turns it into columns. */
async function toColumns(tx: Tx, input: Input, context: Context) {
  const { type, accountId, toAccountId, categoryId, feeCategoryId, feeAmount } = input;
  if (input.endDate !== null && input.endDate < input.startDate) {
    throw invalid("endDate", "The end date is before the first date");
  }
  const common = {
    name: input.name,
    type,
    accountId,
    notes: input.notes,
    frequency: input.frequency,
    interval: input.interval,
    startDate: input.startDate,
    endDate: input.endDate,
    autoPost: input.autoPost,
  };

  if (type === "transfer") {
    if (toAccountId === null) throw invalid("toAccountId", "Choose an account");
    if (categoryId !== null) throw invalid("categoryId", "A transfer has no category");
    if (input.payee !== null) throw invalid("payee", "A transfer has no payee");
    let values;
    try {
      values = await resolveTransfer(tx, {
        date: context.today,
        fromAccountId: accountId,
        toAccountId,
        amount: input.amount,
        receivedAmount: input.receivedAmount,
        feeAmount,
        feeCategoryId,
        notes: input.notes,
      });
    } catch (error) {
      // The rule calls the sending account `accountId`.
      if (error instanceof DomainError && error.fields?.fromAccountId) {
        throw invalid("accountId", error.fields.fromAccountId);
      }
      throw error;
    }
    if (input.autoPost && values.from.currency !== values.to.currency) {
      throw invalid(
        "autoPost",
        "What arrives changes with the exchange rate, so confirm these yourself",
      );
    }
    return {
      ...common,
      currency: values.from.currency,
      toAccountId,
      toCurrency: values.to.currency,
      categoryId: values.fee?.categoryId ?? null,
      categoryKind: values.fee ? ("expense" as const) : null,
      amountMinor: values.sent,
      receivedMinor: values.received,
      feeMinor: values.fee?.amountMinor ?? null,
      payee: null,
    };
  }

  for (const field of ["toAccountId", "receivedAmount", "feeAmount", "feeCategoryId"] as const) {
    if (input[field] !== null) throw invalid(field, "Only for transfers");
  }
  if (categoryId === null) throw invalid("categoryId", "Choose a category");
  const values = await resolveTransaction(tx, {
    type,
    date: context.today,
    accountId,
    categoryId,
    amount: input.amount,
    refund: false,
    originalAmount: null,
    originalCurrency: null,
    payee: input.payee,
    notes: input.notes,
  });
  return {
    ...common,
    currency: values.currency,
    toAccountId: null,
    toCurrency: null,
    categoryId: values.categoryId,
    categoryKind: values.kind,
    amountMinor: values.amountMinor < 0n ? -values.amountMinor : values.amountMinor,
    receivedMinor: null,
    feeMinor: null,
    payee: input.payee,
  };
}

function assertRecentStart(startDate: string, context: Context) {
  if (startDate < addDays(context.today, -MAX_BEHIND_DAYS)) {
    throw invalid("startDate", "Start no more than a year ago");
  }
}

async function findRule(tx: Tx, id: string) {
  // Another vault's rule is invisible here, so it reads the same as a missing one.
  const [rule] = await tx.select().from(recurringRules).where(eq(recurringRules.id, id));
  if (!rule) throw ruleNotFound();
  return rule;
}

const occurrencesOf = (tx: Tx, ruleId: string) =>
  tx
    .select()
    .from(recurringOccurrences)
    .where(eq(recurringOccurrences.ruleId, ruleId))
    .orderBy(desc(recurringOccurrences.dueDate));

/** The oldest one waiting, or else the next date not yet dealt with. */
function nextDate(rule: Rule, occurrences: Occurrence[], context: Context) {
  const waiting = occurrences.filter((o) => o.status === "pending").map((o) => o.dueDate);
  if (waiting.length > 0) return waiting.sort()[0]!;
  const handled = new Set(occurrences.map((o) => o.dueDate));
  // Looks further only when needed: the longest interval is a hundred years.
  for (const days of [400, 5 * 366, 101 * 366]) {
    const found = dueDates(rule, context.today, addDays(context.today, days)).find(
      (date) => !handled.has(date),
    );
    if (found) return found;
  }
  return null;
}

async function describe(tx: Tx, rule: Rule, context: Context) {
  const occurrences = await occurrencesOf(tx, rule.id);
  return {
    id: rule.id,
    ...template(rule),
    payee: rule.payee,
    notes: rule.notes,
    frequency: rule.frequency,
    interval: rule.interval,
    startDate: rule.startDate,
    endDate: rule.endDate,
    nextDate: nextDate(rule, occurrences, context),
    createdAt: rule.createdAt.toISOString(),
  };
}

export function listRules(userId: string) {
  return locked(userId, async (tx, context) => {
    await catchUp(tx, context);
    const rows = await tx
      .select()
      .from(recurringRules)
      .orderBy(asc(sql`lower(${recurringRules.name})`), asc(recurringRules.id));
    const rules = [];
    for (const rule of rows) rules.push(await describe(tx, rule, context));
    return { rules };
  });
}

/** A rule with its recent history, including whether what it recorded was since deleted. */
export function getRule(userId: string, id: string) {
  return locked(userId, async (tx, context) => {
    await findRule(tx, id);
    await catchUp(tx, context);
    const history = await tx
      .select({ occurrence: recurringOccurrences, deletedAt: transactions.deletedAt })
      .from(recurringOccurrences)
      .leftJoin(transactions, eq(transactions.id, recurringOccurrences.transactionId))
      .where(eq(recurringOccurrences.ruleId, id))
      .orderBy(desc(recurringOccurrences.dueDate))
      .limit(HISTORY_LIMIT);
    return {
      ...(await describe(tx, await findRule(tx, id), context)),
      occurrences: history.map(({ occurrence, deletedAt }) => ({
        dueDate: occurrence.dueDate,
        status: occurrence.status,
        transactionId: occurrence.transactionId,
        transactionDeleted:
          occurrence.status === "posted" &&
          (occurrence.transactionId === null || deletedAt !== null),
        problem: occurrence.problem,
      })),
    };
  });
}

export function createRule(userId: string, input: z.input<typeof ruleSchema>) {
  const data = ruleSchema.parse(input);
  return locked(userId, async (tx, context) => {
    assertRecentStart(data.startDate, context);
    const columns = await toColumns(tx, data, context);
    const [row] = await tx
      .insert(recurringRules)
      .values({ vaultId: context.vaultId, ...columns })
      .returning({ id: recurringRules.id });
    await catchUp(tx, context);
    return describe(tx, await findRule(tx, row!.id), context);
  });
}

/**
 * Replaces a rule. What is already waiting stays waiting and takes the new details. A new
 * schedule has to start after everything recorded so far, so that no period is counted twice.
 */
export function replaceRule(userId: string, id: string, input: z.input<typeof ruleSchema>) {
  const data = ruleSchema.parse(input);
  return locked(userId, async (tx, context) => {
    await findRule(tx, id);
    // Whatever fell due under the old rule is settled first.
    await catchUp(tx, context);
    const old = await findRule(tx, id);
    const columns = await toColumns(tx, data, context);

    const moved =
      old.startDate !== data.startDate ||
      old.frequency !== data.frequency ||
      old.interval !== data.interval;
    if (moved) {
      assertRecentStart(data.startDate, context);
      const [latest] = await occurrencesOf(tx, id);
      if (latest && data.startDate <= latest.dueDate) {
        throw invalid("startDate", `For a new schedule, choose a date after ${latest.dueDate}`);
      }
    }

    await tx
      .update(recurringRules)
      .set({ ...columns, updatedAt: new Date() })
      .where(eq(recurringRules.id, id));
    await catchUp(tx, context);
    return describe(tx, await findRule(tx, id), context);
  });
}

/** Removes the rule and its list of due dates. What it already recorded stays. */
export function deleteRule(userId: string, id: string) {
  return locked(userId, async (tx) => {
    await findRule(tx, id);
    await tx.delete(recurringRules).where(eq(recurringRules.id, id));
  });
}

// ---- Due and upcoming ----

export function upcoming(userId: string, days: number) {
  return locked(userId, async (tx, context) => {
    await catchUp(tx, context);
    const rules = await tx.select().from(recurringRules);
    const from = addDays(context.today, 1);
    const to = addDays(context.today, days);

    const due = [];
    const later = [];
    for (const rule of rules) {
      const occurrences = await occurrencesOf(tx, rule.id);
      const item = (dueDate: string, problem: string | null = null) => ({
        ruleId: rule.id,
        ...template(rule),
        dueDate,
        problem,
      });
      for (const o of occurrences) {
        if (o.status === "pending") due.push(item(o.dueDate, o.problem));
      }
      const handled = new Set(occurrences.map((o) => o.dueDate));
      for (const date of dueDates(rule, from, to)) {
        if (!handled.has(date)) later.push(item(date));
      }
    }
    const byDate = (a: { dueDate: string; name: string }, b: { dueDate: string; name: string }) =>
      a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name);
    return { today: context.today, due: due.sort(byDate), upcoming: later.sort(byDate) };
  });
}

/**
 * The row for one due date of a rule, writing it first if it has not arrived yet: a bill paid or
 * a salary received early.
 */
async function occurrenceOn(tx: Tx, rule: Rule, dueDate: string, context: Context) {
  const find = () =>
    tx
      .select()
      .from(recurringOccurrences)
      .where(
        and(eq(recurringOccurrences.ruleId, rule.id), eq(recurringOccurrences.dueDate, dueDate)),
      );
  const [existing] = await find();
  if (existing) return existing;
  if (!isDue(rule, dueDate)) throw invalid("dueDate", "This rule has nothing due on that date");
  if (dueDate > addDays(context.today, MAX_AHEAD_DAYS)) {
    throw invalid("dueDate", "That is too far ahead");
  }
  await tx.insert(recurringOccurrences).values({
    vaultId: context.vaultId,
    ruleId: rule.id,
    dueDate,
    auto: rule.autoPost,
  });
  const [created] = await find();
  return created!;
}

/** Works on one due date of one rule. */
function onOccurrence(
  userId: string,
  id: string,
  dueDate: string,
  work: (tx: Tx, rule: Rule, occurrence: Occurrence, context: Context) => Promise<void>,
) {
  return locked(userId, async (tx, context) => {
    await findRule(tx, id);
    await catchUp(tx, context);
    const rule = await findRule(tx, id);
    const occurrence = await occurrenceOn(tx, rule, dueDate, context);
    await work(tx, rule, occurrence, context);
    const [saved] = await tx
      .select()
      .from(recurringOccurrences)
      .where(eq(recurringOccurrences.id, occurrence.id));
    return {
      ruleId: id,
      dueDate,
      status: saved!.status,
      transactionId: saved!.transactionId,
    };
  });
}

export function confirmOccurrence(
  userId: string,
  id: string,
  input: z.input<typeof confirmSchema>,
) {
  const { dueDate, ...overrides } = confirmSchema.parse(input);
  return onOccurrence(userId, id, dueDate, async (tx, rule, occurrence, context) => {
    if (occurrence.status !== "pending") throw alreadyHandled();
    const transactionId = await post(tx, rule, dueDate, overrides, context);
    await setOccurrence(tx, occurrence.id, { status: "posted", transactionId, problem: null });
  });
}

export function skipOccurrence(userId: string, id: string, dueDate: string) {
  return onOccurrence(userId, id, dueDate, async (tx, _rule, occurrence) => {
    if (occurrence.status === "posted") throw alreadyHandled();
    await setOccurrence(tx, occurrence.id, { status: "skipped", problem: null });
  });
}

/**
 * Puts a skipped one, or one whose transaction was deleted, back to waiting. It is then left for
 * the user to confirm, even on an automatic rule.
 */
export function reopenOccurrence(userId: string, id: string, dueDate: string) {
  return onOccurrence(userId, id, dueDate, async (tx, _rule, occurrence) => {
    if (occurrence.status === "pending") return;
    if (occurrence.status === "posted" && occurrence.transactionId) {
      const [row] = await tx
        .select({ deletedAt: transactions.deletedAt })
        .from(transactions)
        .where(eq(transactions.id, occurrence.transactionId));
      if (!row!.deletedAt) throw alreadyHandled();
    }
    await setOccurrence(tx, occurrence.id, {
      status: "pending",
      auto: false,
      transactionId: null,
      problem: null,
    });
  });
}

/** Brings the vault up to date. Safe to run as often as wanted. */
export function runRecurring(userId: string) {
  return locked(userId, async (tx, context) => {
    const posted = await catchUp(tx, context);
    const waiting = await tx
      .select({ problem: recurringOccurrences.problem })
      .from(recurringOccurrences)
      .where(eq(recurringOccurrences.status, "pending"));
    return {
      posted,
      pending: waiting.length,
      failed: waiting.filter((o) => o.problem !== null).length,
    };
  });
}
