import { handle } from "@/lib/api/handler";
import {
  deleteGoalContract,
  getGoalContract,
  replaceGoalContract,
} from "@/modules/goals/contracts";
import { deleteGoal, getGoal, replaceGoal } from "@/modules/goals/service";

export const GET = handle(getGoalContract, ({ user, params }) => getGoal(user.id, params.id));

export const PUT = handle(replaceGoalContract, ({ user, params, body }) =>
  replaceGoal(user.id, params.id, body),
);

export const DELETE = handle(deleteGoalContract, ({ user, params }) =>
  deleteGoal(user.id, params.id),
);
