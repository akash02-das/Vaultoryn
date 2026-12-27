import { handle } from "@/lib/api/handler";
import { accountSummaryContract } from "@/modules/accounts/contracts";
import { summarizeAccounts } from "@/modules/accounts/service";

export const GET = handle(accountSummaryContract, ({ user }) => summarizeAccounts(user.id));
