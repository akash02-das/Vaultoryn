import { handle } from "@/lib/api/handler";
import { archiveGoalContract } from "@/modules/goals/contracts";
import { setGoalArchived } from "@/modules/goals/service";

export const POST = handle(archiveGoalContract, ({ user, params }) =>
  setGoalArchived(user.id, params.id, true),
);
