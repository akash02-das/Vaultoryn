import { handle } from "@/lib/api/handler";
import {
  createTransferContract,
  listTransfersContract,
} from "@/modules/transactions/transfer-contracts";
import { createTransfer, listTransfers } from "@/modules/transactions/transfers";

export const GET = handle(listTransfersContract, async ({ user, query }) => ({
  transfers: await listTransfers(user.id, {
    limit: query.limit,
    accountId: query.accountId,
    deleted: query.deleted === "true",
  }),
}));

export const POST = handle(createTransferContract, ({ user, body }) =>
  createTransfer(user.id, body),
);
