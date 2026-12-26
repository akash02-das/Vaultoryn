import { handle } from "@/lib/api/handler";
import {
  deleteTransferContract,
  getTransferContract,
  updateTransferContract,
} from "@/modules/transactions/transfer-contracts";
import { deleteTransfer, getTransfer, updateTransfer } from "@/modules/transactions/transfers";

export const GET = handle(getTransferContract, ({ user, params }) =>
  getTransfer(user.id, params.id),
);

export const PATCH = handle(updateTransferContract, ({ user, params, body }) =>
  updateTransfer(user.id, params.id, body),
);

export const DELETE = handle(deleteTransferContract, ({ user, params }) =>
  deleteTransfer(user.id, params.id),
);
