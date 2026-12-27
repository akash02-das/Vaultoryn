import { handle } from "@/lib/api/handler";
import {
  createTransactionContract,
  listTransactionsContract,
} from "@/modules/transactions/contracts";
import { createTransaction, listTransactions } from "@/modules/transactions/service";

export const GET = handle(listTransactionsContract, async ({ user, query }) => ({
  transactions: await listTransactions(user.id, {
    limit: query.limit,
    accountId: query.accountId,
    deleted: query.deleted === "true",
  }),
}));

export const POST = handle(createTransactionContract, ({ user, body }) =>
  createTransaction(user.id, body),
);
