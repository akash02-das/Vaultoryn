import { handle } from "@/lib/api/handler";
import { restoreTransactionContract } from "@/modules/transactions/contracts";
import { restoreTransaction } from "@/modules/transactions/service";

export const POST = handle(restoreTransactionContract, ({ user, params }) =>
  restoreTransaction(user.id, params.id),
);
