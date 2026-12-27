import { handle } from "@/lib/api/handler";
import { suggestPayees } from "@/modules/transactions/activity";
import { suggestPayeesContract } from "@/modules/transactions/activity-contracts";

export const GET = handle(suggestPayeesContract, async ({ user, query }) => ({
  payees: await suggestPayees(user.id, query.type, query.limit),
}));
