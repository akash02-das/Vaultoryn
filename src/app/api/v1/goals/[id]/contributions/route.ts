import { handle } from "@/lib/api/handler";
import { addContributionContract } from "@/modules/goals/contracts";
import { addContribution } from "@/modules/goals/service";

export const POST = handle(addContributionContract, ({ user, params, body }) =>
  addContribution(user.id, params.id, body),
);
