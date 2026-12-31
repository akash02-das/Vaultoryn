import { handle } from "@/lib/api/handler";
import { removeContributionContract } from "@/modules/goals/contracts";
import { removeContribution } from "@/modules/goals/service";

export const DELETE = handle(removeContributionContract, ({ user, params }) =>
  removeContribution(user.id, params.id, params.contributionId),
);
