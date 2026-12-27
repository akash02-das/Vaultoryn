import { handle } from "@/lib/api/handler";
import { restoreTransferContract } from "@/modules/transactions/transfer-contracts";
import { restoreTransfer } from "@/modules/transactions/transfers";

export const POST = handle(restoreTransferContract, ({ user, params }) =>
  restoreTransfer(user.id, params.id),
);
