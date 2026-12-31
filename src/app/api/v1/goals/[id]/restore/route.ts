import { handle } from "@/lib/api/handler";
import { restoreGoalContract } from "@/modules/goals/contracts";
import { setGoalArchived } from "@/modules/goals/service";

export const POST = handle(restoreGoalContract, ({ user, params }) =>
  setGoalArchived(user.id, params.id, false),
);
