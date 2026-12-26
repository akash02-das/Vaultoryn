import { handle } from "@/lib/api/handler";
import {
  deleteTransactionContract,
  getTransactionContract,
  updateTransactionContract,
} from "@/modules/transactions/contracts";
import {
  deleteTransaction,
  getTransaction,
  updateTransaction,
} from "@/modules/transactions/service";

export const GET = handle(getTransactionContract, ({ user, params }) =>
  getTransaction(user.id, params.id),
);

export const PATCH = handle(updateTransactionContract, ({ user, params, body }) =>
  updateTransaction(user.id, params.id, body),
);

export const DELETE = handle(deleteTransactionContract, ({ user, params }) =>
  deleteTransaction(user.id, params.id),
);
