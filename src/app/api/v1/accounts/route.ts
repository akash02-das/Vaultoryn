import { handle } from "@/lib/api/handler";
import { createAccountContract, listAccountsContract } from "@/modules/accounts/contracts";
import { createAccount, listAccounts } from "@/modules/accounts/service";

export const GET = handle(listAccountsContract, async ({ user, query }) => ({
  accounts: await listAccounts(user.id, { includeArchived: query.includeArchived === "true" }),
}));

export const POST = handle(createAccountContract, ({ user, body }) => createAccount(user.id, body));
