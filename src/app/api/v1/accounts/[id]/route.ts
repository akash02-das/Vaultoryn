import { handle } from "@/lib/api/handler";
import {
  deleteAccountContract,
  getAccountContract,
  updateAccountContract,
} from "@/modules/accounts/contracts";
import { deleteAccount, getAccount, updateAccount } from "@/modules/accounts/service";

export const GET = handle(getAccountContract, ({ user, params }) => getAccount(user.id, params.id));

export const PATCH = handle(updateAccountContract, ({ user, params, body }) =>
  updateAccount(user.id, params.id, body),
);

export const DELETE = handle(deleteAccountContract, ({ user, params }) =>
  deleteAccount(user.id, params.id),
);
